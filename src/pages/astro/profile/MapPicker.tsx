/**
 * 地图选点弹窗（对齐 app 端 MapPickerPage / map_picker.html）。
 *
 * 腾讯位置服务 JS API GL 渲染（2D、中心大头针、zoom13）+ WebServiceAPI
 * 搜索建议 / 逆地理编码（JSONP，见 lbs.ts）。交互镜像 app：
 * - 搜索建议选中 → setCenter 居中并钉住结果标题（拖动不再覆盖气泡）；
 * - 拖动/点图 → 逆地理区县名（为空回退城市名，同点 5 位小数去重）；
 * - Select → 返回 { name, latitude, longitude }（GCJ-02，与 app 同坐标系）；
 * - GL 脚本 25s 超时 + 错误态重试；每次打开重新初始化（destroyOnHidden）。
 *
 * key 来自 GET /astro/profile/list 的 mapKey（application.yml 下发，见后端）。
 */
import {
  EnvironmentOutlined,
  ReloadOutlined,
  SearchOutlined,
} from '@ant-design/icons';
import { Button, Input, Modal, message, Spin } from 'antd';
import React, { useCallback, useEffect, useRef, useState } from 'react';

import { type PlaceSuggestion, reverseGeocode, suggest } from './lbs';

// ---------------------------------------------------------------------------
// TMap GL 最小类型声明（仅覆盖本组件用到的能力）
// ---------------------------------------------------------------------------

interface TMapLatLng {
  lat: number;
  lng: number;
  getLat(): number;
  getLng(): number;
}

interface TMapMap {
  on(
    event: string,
    handler: (e?: { latLng?: TMapLatLng; latlng?: TMapLatLng }) => void,
  ): void;
  getCenter(): TMapLatLng;
  setCenter(center: TMapLatLng): void;
  destroy(): void;
}

interface TMapNamespace {
  Map: new (
    container: HTMLElement,
    options: {
      center: TMapLatLng;
      zoom?: number;
      viewMode?: '2D' | '3D';
      showControl?: boolean;
    },
  ) => TMapMap;
  LatLng: new (lat: number, lng: number) => TMapLatLng;
}

declare global {
  interface Window {
    TMap?: TMapNamespace;
  }
}

// ---------------------------------------------------------------------------
// GL 脚本加载（模块级缓存：GL 全局只需注入一次）
// ---------------------------------------------------------------------------

let glPromise: Promise<TMapNamespace> | null = null;
let glKeyUsed = '';

function loadGL(key: string): Promise<TMapNamespace> {
  if (glPromise && glKeyUsed === key) return glPromise;
  glKeyUsed = key;
  glPromise = new Promise<TMapNamespace>((resolve, reject) => {
    const script = document.createElement('script');
    const timer = window.setTimeout(() => {
      glPromise = null;
      reject(new Error('地图加载超时,请检查网络后重试'));
    }, 25000);
    script.onload = () => {
      window.clearTimeout(timer);
      const TMap = window.TMap;
      if (!TMap) {
        glPromise = null;
        reject(new Error('地图服务鉴权失败'));
        return;
      }
      resolve(TMap);
    };
    script.onerror = () => {
      window.clearTimeout(timer);
      glPromise = null;
      reject(new Error('地图加载失败,请检查网络'));
    };
    script.src = `https://map.qq.com/api/gljs?v=1.exp&key=${encodeURIComponent(key)}`;
    document.head.appendChild(script);
  });
  return glPromise;
}

// ---------------------------------------------------------------------------

export interface MapPickResult {
  name: string;
  latitude: number;
  longitude: number;
}

export interface MapPickerProps {
  open: boolean;
  mapKey: string;
  initialName: string;
  initialLatitude: number;
  initialLongitude: number;
  onCancel: () => void;
  onSelect: (result: MapPickResult) => void;
}

/** 无历史坐标时的默认中心（镜像 app TencentMapConfig） */
const FALLBACK_LAT = 39.54;
const FALLBACK_LNG = 116.24;

const MapPicker: React.FC<MapPickerProps> = ({
  open,
  mapKey,
  initialName,
  initialLatitude,
  initialLongitude,
  onCancel,
  onSelect,
}) => {
  const containerRef = useRef<HTMLDivElement>(null);
  const mapRef = useRef<TMapMap | null>(null);
  /** 上次上报的中心点（轮询去重） */
  const lastRef = useRef<{ lat: number; lng: number } | null>(null);
  /** 搜索选中的固定点：中心回到该点时气泡保留结果标题 */
  const pinnedRef = useRef<{ lat: number; lng: number } | null>(null);
  const geocodeSeqRef = useRef(0);
  const searchDebounceRef = useRef(0);
  /** effect 内读取打开瞬间的初始 props */
  const initialRef = useRef({ initialName, initialLatitude, initialLongitude });
  initialRef.current = { initialName, initialLatitude, initialLongitude };

  const [afterOpen, setAfterOpen] = useState(false);
  const [retrySeq, setRetrySeq] = useState(0);
  const [glState, setGlState] = useState<
    'idle' | 'loading' | 'ready' | 'error'
  >('idle');
  const [glError, setGlError] = useState('');
  const [keyword, setKeyword] = useState('');
  const [searching, setSearching] = useState(false);
  const [suggestions, setSuggestions] = useState<PlaceSuggestion[]>([]);
  const [panelOpen, setPanelOpen] = useState(false);
  /** 气泡地名 + 当前选点（轮询同步） */
  const [bubbleName, setBubbleName] = useState('');
  const [center, setCenter] = useState({ lat: 0, lng: 0 });

  // -- 初始化 / 销毁（每次打开重新 init，关闭即 destroy） ----------------------

  useEffect(() => {
    if (!afterOpen || !open || !mapKey) return undefined;
    let cancelled = false;
    const container = containerRef.current;
    if (!container) return undefined;
    setGlState('loading');
    setGlError('');
    setBubbleName(initialRef.current.initialName);
    const initLat = initialRef.current.initialLatitude || FALLBACK_LAT;
    const initLng = initialRef.current.initialLongitude || FALLBACK_LNG;
    setCenter({ lat: initLat, lng: initLng });
    lastRef.current = null;
    pinnedRef.current = null;
    loadGL(mapKey)
      .then((TMap) => {
        if (cancelled) return;
        const map = new TMap.Map(container, {
          center: new TMap.LatLng(initLat, initLng),
          zoom: 13,
          viewMode: '2D',
          showControl: false,
        });
        mapRef.current = map;
        lastRef.current = { lat: initLat, lng: initLng };
        // 点图：优先 GL click（camelCase latLng）；个别环境回落 latlng。
        map.on('click', (e) => {
          const ll = e?.latLng ?? e?.latlng;
          if (!ll) return;
          const lat = typeof ll.getLat === 'function' ? ll.getLat() : ll.lat;
          const lng = typeof ll.getLng === 'function' ? ll.getLng() : ll.lng;
          map.setCenter(new TMap.LatLng(lat, lng));
        });
        setGlState('ready');
      })
      .catch((error: unknown) => {
        if (cancelled) return;
        setGlState('error');
        setGlError(error instanceof Error ? error.message : '地图初始化失败');
      });
    return () => {
      cancelled = true;
      try {
        mapRef.current?.destroy();
      } catch {
        // 地图尚未初始化完成时销毁会抛错，忽略
      }
      mapRef.current = null;
    };
  }, [afterOpen, open, mapKey, retrySeq]);

  // 中心点轮询（250ms，与 app HTML 一致；不依赖手势事件名）
  useEffect(() => {
    if (glState !== 'ready') return undefined;
    let debounce = 0;
    const timer = window.setInterval(() => {
      const map = mapRef.current;
      if (!map) return;
      try {
        const c = map.getCenter();
        const lat = typeof c.getLat === 'function' ? c.getLat() : c.lat;
        const lng = typeof c.getLng === 'function' ? c.getLng() : c.lng;
        const last = lastRef.current;
        if (
          last &&
          Math.abs(lat - last.lat) <= 1e-6 &&
          Math.abs(lng - last.lng) <= 1e-6
        ) {
          return;
        }
        lastRef.current = { lat, lng };
        setCenter({ lat, lng });
        // 拖动停止 ~500ms 后逆地理（镜像 app 防抖语义）
        window.clearTimeout(debounce);
        debounce = window.setTimeout(() => {
          // 与搜索钉住点相同（5 位小数）则不覆盖气泡标题
          const pinned = pinnedRef.current;
          if (
            pinned &&
            lat.toFixed(5) === pinned.lat.toFixed(5) &&
            lng.toFixed(5) === pinned.lng.toFixed(5)
          ) {
            return;
          }
          geocodeSeqRef.current += 1;
          const seq = geocodeSeqRef.current;
          void reverseGeocode(lat, lng, mapKey)
            .then((geo) => {
              if (seq !== geocodeSeqRef.current) return; // 过期响应
              setBubbleName(geo.district || geo.city || '');
            })
            .catch(() => {
              // 逆地理失败保留上一气泡文案（与 app 一致，不重复弹错）
            });
        }, 500);
      } catch {
        // 地图销毁瞬间忽略
      }
    }, 250);
    return () => {
      window.clearInterval(timer);
      window.clearTimeout(debounce);
    };
  }, [glState, mapKey]);

  // -- 搜索 -----------------------------------------------------------------

  const runSearch = useCallback(
    (kw: string) => {
      const trimmed = kw.trim();
      if (!trimmed) {
        setSuggestions([]);
        setPanelOpen(false);
        return;
      }
      setSearching(true);
      void suggest(trimmed, mapKey)
        .then((rows) => {
          setSuggestions(rows);
          setPanelOpen(true);
        })
        .catch((error: unknown) => {
          message.warning(error instanceof Error ? error.message : '搜索失败');
        })
        .finally(() => setSearching(false));
    },
    [mapKey],
  );

  const handleKeywordChange = useCallback(
    (value: string) => {
      setKeyword(value);
      window.clearTimeout(searchDebounceRef.current);
      searchDebounceRef.current = window.setTimeout(
        () => runSearch(value),
        300,
      );
    },
    [runSearch],
  );

  const pickSuggestion = useCallback((item: PlaceSuggestion) => {
    const map = mapRef.current;
    const TMap = window.TMap;
    if (!map || !TMap) return;
    pinnedRef.current = { lat: item.latitude, lng: item.longitude };
    setBubbleName(item.title);
    setCenter({ lat: item.latitude, lng: item.longitude });
    // 实测 2D 模式下 easeTo 会将中心复位到初始值，用 setCenter（与 app 一致）
    map.setCenter(new TMap.LatLng(item.latitude, item.longitude));
    setPanelOpen(false);
    setKeyword(item.title);
  }, []);

  const handleSelect = useCallback(() => {
    onSelect({
      name: bubbleName || initialRef.current.initialName,
      latitude: center.lat,
      longitude: center.lng,
    });
  }, [bubbleName, center, onSelect]);

  const ready = glState === 'ready';

  return (
    <Modal
      title="选择地点"
      open={open}
      width={720}
      footer={null}
      onCancel={onCancel}
      destroyOnHidden
      afterOpenChange={setAfterOpen}
    >
      <div style={{ position: 'relative' }}>
        {/* 搜索卡（防抖 300ms → suggestion 下拉） */}
        <div style={{ position: 'relative', marginBottom: 12 }}>
          <Input
            allowClear
            value={keyword}
            placeholder="搜索地点（区县 / 地标 / 地址）"
            prefix={<SearchOutlined style={{ color: '#93A7C2' }} />}
            onChange={(e) => handleKeywordChange(e.target.value)}
            onPressEnter={() => runSearch(keyword)}
          />
          {panelOpen && suggestions.length > 0 && (
            <div
              style={{
                position: 'absolute',
                // 高于腾讯 GL 注入的版权角标层（实测 z-index:1000），防止点击被吞
                zIndex: 1100,
                left: 0,
                right: 0,
                top: '100%',
                marginTop: 4,
                maxHeight: 240,
                overflowY: 'auto',
                background: '#fff',
                border: '1px solid #f0f0f0',
                borderRadius: 8,
                boxShadow: '0 6px 16px rgba(0,0,0,0.08)',
              }}
            >
              {suggestions.map((item) => (
                <div
                  key={`${item.title}|${item.latitude}|${item.longitude}`}
                  style={{
                    padding: '8px 12px',
                    cursor: searching ? 'wait' : 'pointer',
                    borderBottom: '1px solid #f5f5f5',
                  }}
                  onClick={() => pickSuggestion(item)}
                  onMouseDown={(e) => e.preventDefault()}
                >
                  <div style={{ fontSize: 14, color: 'rgba(0,0,0,0.88)' }}>
                    {item.title}
                  </div>
                  {item.subtitle && (
                    <div style={{ fontSize: 12, color: 'rgba(0,0,0,0.45)' }}>
                      {item.subtitle}
                    </div>
                  )}
                </div>
              ))}
            </div>
          )}
        </div>

        {/* 地图白卡（GL 渲染区 + 中心大头针 + 气泡）。
            isolation:isolate 把 GL 内部注入元素的高 z-index（版权角标层是
            z-index:1000 的整层）圈进本卡片层叠上下文，避免盖住上方
            搜索建议面板导致点击被吞（线上实测 BUG，见 index.tsx 注释）。 */}
        <div
          style={{
            position: 'relative',
            height: 420,
            borderRadius: 8,
            overflow: 'hidden',
            border: '1px solid #f0f0f0',
            isolation: 'isolate',
          }}
        >
          <div ref={containerRef} style={{ width: '100%', height: '100%' }} />
          {glState !== 'ready' && (
            <div
              style={{
                position: 'absolute',
                inset: 0,
                display: 'flex',
                flexDirection: 'column',
                alignItems: 'center',
                justifyContent: 'center',
                gap: 12,
                background: '#fafafa',
              }}
            >
              {(glState === 'loading' || glState === 'idle') && (
                <>
                  <Spin />
                  <div style={{ color: 'rgba(0,0,0,0.45)' }}>地图加载中…</div>
                </>
              )}
              {glState === 'error' && (
                <>
                  <div style={{ color: 'rgba(0,0,0,0.65)' }}>{glError}</div>
                  <Button
                    icon={<ReloadOutlined />}
                    onClick={() => setRetrySeq((n) => n + 1)}
                  >
                    重试
                  </Button>
                </>
              )}
            </div>
          )}
          {ready && (
            <div
              style={{ pointerEvents: 'none', position: 'absolute', inset: 0 }}
            >
              {/* 气泡：当前选点地名 */}
              <div
                style={{
                  position: 'absolute',
                  left: '50%',
                  top: '50%',
                  transform: 'translate(-50%, -150%)',
                  background: '#fff',
                  borderRadius: 8,
                  padding: '4px 12px',
                  boxShadow: '0 2px 8px rgba(0,0,0,0.15)',
                  fontSize: 13,
                  color: 'rgba(0,0,0,0.88)',
                  maxWidth: 320,
                  whiteSpace: 'nowrap',
                  overflow: 'hidden',
                  textOverflow: 'ellipsis',
                }}
              >
                {bubbleName || '未识别地点'}
              </div>
              {/* 中心大头针 */}
              <div
                style={{
                  position: 'absolute',
                  left: '50%',
                  top: '50%',
                  transform: 'translate(-50%, -100%)',
                  fontSize: 26,
                  color: '#1677ff',
                  filter: 'drop-shadow(0 2px 2px rgba(0,0,0,0.3))',
                }}
              >
                <EnvironmentOutlined />
              </div>
            </div>
          )}
        </div>

        {/* 底部操作 */}
        <div
          style={{
            display: 'flex',
            justifyContent: 'flex-end',
            gap: 8,
            marginTop: 16,
          }}
        >
          <Button onClick={onCancel}>取消</Button>
          <Button type="primary" disabled={!ready} onClick={handleSelect}>
            Select
          </Button>
        </div>
      </div>
    </Modal>
  );
};

export default MapPicker;
