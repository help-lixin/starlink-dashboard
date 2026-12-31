/**
 * 排盘管理（astro-service report/generate + chart/svg）。
 *
 * 排版参考宫神星网「快速制图」，功能口径移植 app 端 transit_synastry：
 * - 快速制图表单：姓名 / 出生时间（双历法 BirthDatePicker，与档案管理同款）/
 *   地点（地图选点 MapPicker）/ 经度·纬度（度+半球+分三列）/ 时区（UTC 目录）/
 *   宫位制（九种，默认普拉西德制）/ 更新星图 / 重置；
 * - 制图人信息卡：姓名、出生时间、地点、经纬度、时区（UTC +8.00 式）、
 *   回归黄道+宫位制（无时主星——2026-12 产品裁决）；
 * - 星盘卡：服务端 SVG 直渲染（viewBox 1400）；
 * - 相位表卡：全 SVG 下三角阶梯（AspectGrid，格宽自适应无滚动）；
 * - 七页签：特征/黄道/宫位/法达/小限/阿拉伯/恒星（TabPanels）。
 *
 * 数据流：更新星图并行调 report/generate（信封解包）与 chart/svg（裸文本），
 * 两者都成功才更新；失败 toast 服务端 msg、保留原盘（镜像 app 行为）。
 */
import { EditOutlined, EnvironmentOutlined } from '@ant-design/icons';
import { useLocation } from '@umijs/max';
import { Button, Form, Input, InputNumber, message, Select } from 'antd';
import dayjs, { type Dayjs } from 'dayjs';
import React, { useCallback, useEffect, useState } from 'react';

import BirthDatePicker from '@/components/astro/BirthDatePicker';
import { decimalToParts, partsToDecimal } from '@/components/astro/geo';
import {
  DEFAULT_GMT_MINUTES,
  formatGmtLabel,
  GMT_OPTIONS,
  HEMI_LAT_OPTIONS,
  HEMI_LON_OPTIONS,
} from '@/components/astro/gmt';
import MapPicker, { type MapPickResult } from '@/components/astro/MapPicker';
import {
  buildChartRequestBody,
  type ChartReport,
  fetchChartSvg,
  generateReport,
  HOUSE_SYSTEMS,
} from '@/services/astro/chart';
import { listProfiles } from '@/services/astro/profile';

import './index.css';
import AspectGridView from './AspectGrid';
import ChartWheel from './ChartWheel';
import { mapProfileToChartForm } from './profilePrefill';
import { type ChartPageData, mapChartReport } from './reportMapper';
import SubjectInfoCard from './SubjectInfoCard';
import TabPanels from './TabPanels';

// ---------------------------------------------------------------------------
// 表单模型与小工具
// ---------------------------------------------------------------------------

interface ChartFormValues {
  name: string;
  birth?: Dayjs;
  place: string;
  lonDeg?: number;
  lonHemi?: 'E' | 'W';
  lonMin?: number;
  latDeg?: number;
  latHemi?: 'N' | 'S';
  latMin?: number;
  /** `UTC +8` 式标签（GMT_OPTIONS value） */
  gmtLabel: string;
  /** 宫位制 apiName（默认 Placidus） */
  house: string;
}

const DEFAULT_HOUSE = 'Placidus';

const pad2 = (n: number) => String(n).padStart(2, '0');

/** dayjs → 本地钟面 `yyyy-MM-ddTHH:mm:ss`（时区语义由 timezone 字段表达） */
function toLocalIso(value: Dayjs): string {
  return `${value.year()}-${pad2(value.month() + 1)}-${pad2(value.date())}T${pad2(
    value.hour(),
  )}:${pad2(value.minute())}:00`;
}

/** `UTC +8` → `UTC +8.00`（信息卡展示口径，参考原型） */
function gmtDottedLabel(label: string): string {
  const match = /^UTC ?([+-]?\d{1,2})(?::(\d{2}))?$/.exec(label.trim());
  if (!match) return label;
  const sign = match[1].startsWith('-') ? '-' : '+';
  const hours = Math.abs(Number.parseInt(match[1], 10));
  const mins = match[2] ? Number.parseInt(match[2], 10) : 0;
  return `UTC ${sign}${hours}.${pad2(mins)}`;
}

/** 度/半球/分 → `112 E 07  28 N 00`（信息卡展示口径，参考原型） */
function coordLabelText(
  deg: number | undefined,
  hemi: string | undefined,
  min: number | undefined,
): string {
  return `${deg ?? 0} ${hemi ?? 'E'} ${pad2(min ?? 0)}`;
}

/** 度/分校验规则（required + 范围；半球无值默认 E/N 镜像 app 滚轮语义） */
function coordRules(
  requiredMessage: string,
  rangeMessage: string,
  max: number,
): React.ComponentProps<typeof Form.Item>['rules'] {
  return [
    { required: true, message: requiredMessage },
    {
      validator: (_rule: unknown, value?: number) =>
        value == null || (value >= 0 && value <= max)
          ? Promise.resolve()
          : Promise.reject(new Error(rangeMessage)),
    },
  ];
}

const LON_MAX = 180;
const LAT_MAX = 90;

// ---------------------------------------------------------------------------
// 页面
// ---------------------------------------------------------------------------

const AstroCalculatePage: React.FC = () => {
  const [form] = Form.useForm<ChartFormValues>();
  const location = useLocation();
  /** 档案管理「排盘」入口携带的资料 id */
  const profileId = new URLSearchParams(location.search).get('profileId');

  /** 星盘 SVG（空 = 尚未排盘） */
  const [chartSvg, setChartSvg] = useState('');
  /** 七页签 + 相位表数据 */
  const [data, setData] = useState<ChartPageData | null>(null);
  const [casting, setCasting] = useState(false);
  /** 地图选点 key（/astro/profile/list 下发；与档案管理页同源） */
  const [mapKey, setMapKey] = useState('');
  const [pickerOpen, setPickerOpen] = useState(false);
  const [pickerInitial, setPickerInitial] = useState({
    name: '',
    latitude: 0,
    longitude: 0,
  });

  // -- 表单 ⇄ 展示 -----------------------------------------------------------

  const currentInfo = useCallback((): {
    name: string;
    birthText: string;
    place: string;
    coordText: string;
    gmtText: string;
    houseLabel: string;
  } => {
    const values = form.getFieldsValue();
    const house = HOUSE_SYSTEMS.find((h) => h.apiName === values.house);
    return {
      name: (values.name ?? '').trim() || '未命名',
      birthText: values.birth
        ? `${values.birth.year()}-${pad2(values.birth.month() + 1)}-${pad2(
            values.birth.date(),
          )} ${pad2(values.birth.hour())}:${pad2(values.birth.minute())}`
        : '—',
      place: (values.place ?? '').trim(),
      coordText: `${coordLabelText(
        values.lonDeg,
        values.lonHemi,
        values.lonMin,
      )}  ${coordLabelText(values.latDeg, values.latHemi, values.latMin)}`,
      gmtText: gmtDottedLabel(
        values.gmtLabel ?? formatGmtLabel(DEFAULT_GMT_MINUTES),
      ),
      houseLabel: house?.label ?? values.house,
    };
  }, [form]);

  const [info, setInfo] = useState({
    name: '',
    birthText: '',
    place: '',
    coordText: '',
    gmtText: '',
    houseLabel: '',
  });

  const refreshInfo = useCallback(() => {
    setInfo(currentInfo());
  }, [currentInfo]);

  // -- 更新星图 ---------------------------------------------------------------

  const cast = useCallback(async () => {
    let values: ChartFormValues;
    try {
      values = await form.validateFields();
    } catch {
      return; // 校验失败：字段旁已提示
    }
    const birth = values.birth;
    if (!birth) return;
    setCasting(true);
    try {
      const body = buildChartRequestBody({
        datetime: toLocalIso(birth),
        location: values.place.trim(),
        latitude: partsToDecimal(values.latDeg, values.latHemi, values.latMin),
        longitude: partsToDecimal(values.lonDeg, values.lonHemi, values.lonMin),
        gmtLabel: values.gmtLabel,
        houseApiName: values.house,
      });
      const [report, svg] = await Promise.all([
        generateReport(body),
        fetchChartSvg(body),
      ]);
      setChartSvg(svg);
      setData(mapChartReport(report as ChartReport));
      setInfo(currentInfo());
      message.success('星图已更新');
    } catch (error) {
      // 服务端 msg 已由 unwrap/request 拦截层提示；此处保留原盘
      if (
        error instanceof Error &&
        error.message &&
        !error.message.includes('Request')
      ) {
        message.error(error.message);
      }
    } finally {
      setCasting(false);
    }
  }, [currentInfo, form]);

  // -- 表单初始值 / 重置（demo 默认盘：当前时刻 + 深圳；2026-12 产品裁决） ----

  const demoFormValues = useCallback((): ChartFormValues => {
    return {
      name: 'demo',
      // 进入页面 / 点击重置那一刻的当前时间
      birth: dayjs(),
      place: '深圳市',
      // 深圳 114.058°E 22.543°N → 114°E03' / 22°N33'
      lonDeg: 114,
      lonHemi: 'E',
      lonMin: 3,
      latDeg: 22,
      latHemi: 'N',
      latMin: 33,
      gmtLabel: formatGmtLabel(DEFAULT_GMT_MINUTES),
      house: DEFAULT_HOUSE,
    };
  }, []);

  // -- 初始化：demo 默认盘 + 档案跳转回填（profileId）并自动排盘 -------------
  useEffect(() => {
    // 先按既有行为加载 demo 默认盘（避免等待网络期间表单空白）
    form.setFieldsValue(demoFormValues());
    refreshInfo();

    let cancelled = false;
    const init = async () => {
      try {
        const list = await listProfiles();
        if (cancelled) return;
        setMapKey(list.mapKey ?? '');
        if (!profileId) return;
        const doc = (list.documents ?? []).find((d) => d.id === profileId);
        if (!doc) {
          message.warning('未找到该档案资料，已加载默认示例');
          return;
        }
        form.setFieldsValue({
          ...demoFormValues(),
          ...mapProfileToChartForm(doc),
          house: DEFAULT_HOUSE,
        });
        refreshInfo();
        void cast();
      } catch {
        if (cancelled) return;
        setMapKey('');
      }
    };
    void init();
    return () => {
      cancelled = true;
    };
  }, [cast, demoFormValues, form, profileId, refreshInfo]);

  const handleReset = useCallback(() => {
    form.setFieldsValue(demoFormValues());
    refreshInfo();
    message.success('已重置');
  }, [demoFormValues, form, refreshInfo]);

  // -- 地图选点 ---------------------------------------------------------------

  const openPicker = useCallback(() => {
    const values = form.getFieldsValue();
    setPickerInitial({
      name: (values.place as string) ?? '',
      latitude: partsToDecimal(values.latDeg, values.latHemi, values.latMin),
      longitude: partsToDecimal(values.lonDeg, values.lonHemi, values.lonMin),
    });
    setPickerOpen(true);
  }, [form]);

  /** Select 回填：地点 + 度/半球/分（decimalToParts 镜像 app format 语义） */
  const applyMapPick = useCallback(
    (result: MapPickResult) => {
      const lon = decimalToParts(result.longitude, LON_MAX, 'E', 'W');
      const lat = decimalToParts(result.latitude, LAT_MAX, 'N', 'S');
      if (!lon || !lat) {
        message.error('所选地点坐标超出可录入范围');
        return;
      }
      form.setFieldsValue({
        place: result.name,
        lonDeg: lon.deg,
        lonHemi: lon.h as 'E' | 'W',
        lonMin: lon.min,
        latDeg: lat.deg,
        latHemi: lat.h as 'N' | 'S',
        latMin: lat.min,
      });
      setPickerOpen(false);
      message.success('已回填地点与经纬度');
    },
    [form],
  );

  // -- 渲染 -------------------------------------------------------------------

  return (
    <div className="chart-page" data-pw="chart-page">
      {/* ① 快速制图 */}
      <div className="chart-card">
        <div className="chart-card-title">
          <span className="chart-pen">
            <EditOutlined />
          </span>
          快速制图
        </div>
        <Form form={form} layout="horizontal" component={false}>
          <div className="chart-form-row">
            <div className="chart-fld">
              <span className="chart-fld-label">姓名</span>
              <Form.Item
                name="name"
                rules={[{ required: true, message: '请输入姓名' }]}
                style={{ marginBottom: 0 }}
              >
                <Input style={{ width: 130 }} maxLength={64} data-pw="name" />
              </Form.Item>
            </div>
            <div className="chart-fld">
              <span className="chart-fld-label">出生时间</span>
              <Form.Item
                name="birth"
                rules={[{ required: true, message: '请选择出生时间' }]}
                style={{ marginBottom: 0 }}
              >
                {/* 双历法：同一 DatePicker（面板头部切换公历/农历，UI 完全一致） */}
                <BirthDatePicker />
              </Form.Item>
            </div>
            <div className="chart-fld">
              <span className="chart-fld-label">地点</span>
              <div className="chart-place-row">
                <Form.Item
                  name="place"
                  rules={[{ required: true, message: '地点不能为空' }]}
                  style={{ marginBottom: 0 }}
                >
                  <Input
                    style={{ width: 170 }}
                    maxLength={128}
                    placeholder="请输入地点"
                    data-pw="place"
                  />
                </Form.Item>
                {mapKey ? (
                  <Button
                    icon={<EnvironmentOutlined />}
                    onClick={openPicker}
                    data-pw="map-btn"
                  >
                    地图
                  </Button>
                ) : null}
              </div>
            </div>
            <div className="chart-fld">
              <span className="chart-fld-label">经度</span>
              <div className="chart-tri">
                <Form.Item
                  name="lonDeg"
                  rules={coordRules('请输入度数', '度数需在 0~180', LON_MAX)}
                  style={{ marginBottom: 0 }}
                >
                  <InputNumber
                    min={0}
                    max={LON_MAX}
                    precision={0}
                    placeholder="度"
                    style={{ width: 56 }}
                    data-pw="lon-deg"
                  />
                </Form.Item>
                <Form.Item
                  name="lonHemi"
                  rules={[{ required: true, message: '选择半球' }]}
                  style={{ marginBottom: 0 }}
                >
                  <Select
                    options={HEMI_LON_OPTIONS}
                    style={{ width: 52 }}
                    data-pw="lon-hemi"
                  />
                </Form.Item>
                <Form.Item
                  name="lonMin"
                  rules={coordRules('请输入分数', '分数需在 0~59', 59)}
                  style={{ marginBottom: 0 }}
                >
                  <InputNumber
                    min={0}
                    max={59}
                    precision={0}
                    placeholder="分"
                    style={{ width: 56 }}
                    data-pw="lon-min"
                  />
                </Form.Item>
              </div>
            </div>
            <div className="chart-fld">
              <span className="chart-fld-label">纬度</span>
              <div className="chart-tri">
                <Form.Item
                  name="latDeg"
                  rules={coordRules('请输入度数', '度数需在 0~90', LAT_MAX)}
                  style={{ marginBottom: 0 }}
                >
                  <InputNumber
                    min={0}
                    max={LAT_MAX}
                    precision={0}
                    placeholder="度"
                    style={{ width: 56 }}
                    data-pw="lat-deg"
                  />
                </Form.Item>
                <Form.Item
                  name="latHemi"
                  rules={[{ required: true, message: '选择半球' }]}
                  style={{ marginBottom: 0 }}
                >
                  <Select
                    options={HEMI_LAT_OPTIONS}
                    style={{ width: 52 }}
                    data-pw="lat-hemi"
                  />
                </Form.Item>
                <Form.Item
                  name="latMin"
                  rules={coordRules('请输入分数', '分数需在 0~59', 59)}
                  style={{ marginBottom: 0 }}
                >
                  <InputNumber
                    min={0}
                    max={59}
                    precision={0}
                    placeholder="分"
                    style={{ width: 56 }}
                    data-pw="lat-min"
                  />
                </Form.Item>
              </div>
            </div>
            <div className="chart-fld">
              <span className="chart-fld-label">时区</span>
              <Form.Item
                name="gmtLabel"
                rules={[{ required: true, message: '请选择时区' }]}
                style={{ marginBottom: 0 }}
              >
                <Select
                  options={GMT_OPTIONS}
                  showSearch
                  optionFilterProp="label"
                  style={{ width: 108 }}
                  data-pw="gmt"
                />
              </Form.Item>
            </div>
            <div className="chart-fld">
              <span className="chart-fld-label">宫位制</span>
              <Form.Item name="house" style={{ marginBottom: 0 }}>
                <Select
                  options={HOUSE_SYSTEMS.map((h) => ({
                    value: h.apiName,
                    label: h.label,
                  }))}
                  style={{ width: 128 }}
                  data-pw="house"
                />
              </Form.Item>
            </div>
            <div className="chart-actions">
              <Button
                type="primary"
                loading={casting}
                onClick={cast}
                style={{
                  height: 30,
                  padding: '0 16px',
                  background: '#bf3b2b',
                }}
                data-pw="cast"
              >
                更新星图
              </Button>
              <button
                type="button"
                className="chart-btn-link"
                onClick={handleReset}
                data-pw="reset"
              >
                重置
              </button>
            </div>
          </div>
        </Form>
      </div>

      {/* ②③④ 主体两栏 + ⑤ 七页签 */}
      <div className="chart-main">
        <div className="chart-col-l">
          <SubjectInfoCard info={info} />
          <div className="chart-card chart-aspect-card">
            {data ? (
              <AspectGridView grid={data.aspects} />
            ) : (
              <div className="chart-aspect-empty">暂无相位数据</div>
            )}
          </div>
        </div>
        <div className="chart-col-r">
          {chartSvg ? (
            <ChartWheel svg={chartSvg} />
          ) : (
            <div className="chart-card chart-aspect-empty">
              点击「更新星图」生成星盘
            </div>
          )}
        </div>
      </div>
      {data ? <TabPanels data={data} /> : null}

      {/* 地图选点弹窗（与档案管理同款） */}
      <MapPicker
        open={pickerOpen}
        mapKey={mapKey}
        initialName={pickerInitial.name}
        initialLatitude={pickerInitial.latitude}
        initialLongitude={pickerInitial.longitude}
        onSelect={applyMapPick}
        onCancel={() => setPickerOpen(false)}
      />
    </div>
  );
};

export default AstroCalculatePage;
