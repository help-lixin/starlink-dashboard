/**
 * 腾讯位置服务 WebServiceAPI（JSONP 封装）。
 *
 * 浏览器直连 fetch 无 CORS 响应头（实测），官方支持 `output=jsonp&callback`
 * 的脚本注入方式（实测 suggestion / geocoder 均返回合法 JSONP 包装）。
 * 语义镜像 app 端 TencentLbsService：5s 超时、status!=0 抛错；
 * 坐标均为 GCJ-02（与 app / 腾讯地图一致，存标签无需转换）。
 */

const LBS_HOST = 'apis.map.qq.com';

/** 请求超时（与 app 端 _timeout 一致） */
const TIMEOUT_MS = 5000;

/** 搜索建议条目（镜像 app PlaceSuggestion） */
export interface PlaceSuggestion {
  title: string;
  /** 列表副标题：省 市 区县 拼接 */
  subtitle: string;
  /** GCJ-02 坐标 */
  latitude: number;
  longitude: number;
}

/** 逆地理编码结果（镜像 app ReverseGeocode，仅取选点所需字段） */
export interface ReverseGeocode {
  /** 区县名（含「市/区」后缀），如「宁乡市」「岳麓区」；可能为空 */
  district: string;
  /** 城市名，如「长沙市」 */
  city: string;
}

/** 脚本序号（回调名唯一性） */
let seq = 0;

interface LbsEnvelope {
  status?: number;
  message?: string;
}

/**
 * JSONP 请求：注入 `<script src=...&output=jsonp&callback=xxx>`，5s 超时。
 * 回调名仅由字母/数字/下划线组成（脚本 URL 参数白名单），不透传用户输入。
 */
function jsonpRequest<T extends LbsEnvelope>(
  path: string,
  params: Record<string, string>,
  key: string,
): Promise<T> {
  return new Promise<T>((resolve, reject) => {
    seq += 1;
    const callback = `__qqLbsJsonp${Date.now()}_${seq}`;
    const query = new URLSearchParams({
      ...params,
      key,
      output: 'jsonp',
      callback,
    });
    const script = document.createElement('script');
    const globalScope = window as unknown as Record<
      string,
      ((body: T) => void) | undefined
    >;

    const cleanup = () => {
      window.clearTimeout(timer);
      delete globalScope[callback];
      script.remove();
    };
    const timer = window.setTimeout(() => {
      cleanup();
      reject(new Error('请求超时,请检查网络'));
    }, TIMEOUT_MS);

    globalScope[callback] = (body: T) => {
      try {
        if ((body?.status ?? -1) !== 0) {
          throw new Error(body?.message || '服务错误');
        }
        resolve(body);
      } catch (error) {
        reject(error instanceof Error ? error : new Error('响应格式异常'));
      } finally {
        cleanup();
      }
    };
    script.onerror = () => {
      cleanup();
      reject(new Error('网络错误,请检查网络'));
    };
    script.src = `https://${LBS_HOST}${path}?${query.toString()}`;
    document.head.appendChild(script);
  });
}

/** 关键词输入提示（地点搜索建议，防抖由调用方负责） */
export async function suggest(
  keyword: string,
  key: string,
): Promise<PlaceSuggestion[]> {
  const body = await jsonpRequest<LbsEnvelope & { data?: unknown }>(
    '/ws/place/v1/suggestion/',
    { keyword },
    key,
  );
  const rows = Array.isArray(body.data) ? body.data : [];
  const out: PlaceSuggestion[] = [];
  for (const item of rows) {
    if (typeof item !== 'object' || item === null) continue;
    const row = item as Record<string, unknown>;
    const location = row.location as Record<string, unknown> | undefined;
    const parts: string[] = [];
    for (const part of [row.province, row.city, row.district]) {
      if (typeof part === 'string' && part) parts.push(part);
    }
    out.push({
      title: typeof row.title === 'string' ? row.title : '',
      subtitle: parts.join(' '),
      latitude:
        typeof location?.lat === 'number'
          ? location.lat
          : Number(location?.lat) || 0,
      longitude:
        typeof location?.lng === 'number'
          ? location.lng
          : Number(location?.lng) || 0,
    });
  }
  return out;
}

/** 逆地理编码：坐标 → 行政区划（区县 / 城市） */
export async function reverseGeocode(
  latitude: number,
  longitude: number,
  key: string,
): Promise<ReverseGeocode> {
  const body = await jsonpRequest<LbsEnvelope & { result?: unknown }>(
    '/ws/geocoder/v1/',
    { location: `${latitude},${longitude}` },
    key,
  );
  const result = (body.result ?? {}) as Record<string, unknown>;
  // 实测线上响应字段为 address_component（单数）；旧文档写作
  // address_components，两者都兼容（与 app 端一致）。
  const components = (result.address_component ??
    result.address_components ??
    {}) as Record<string, unknown>;
  const district = components.district;
  const city = components.city;
  return {
    district: typeof district === 'string' ? district : '',
    city: typeof city === 'string' ? city : '',
  };
}
