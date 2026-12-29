// jsdom 的 TextEncoder/TextDecoder 是残缺 stub，会触发
// esbuild 的 invariant 校验失败（"new TextEncoder().encode('') instanceof Uint8Array" is false）。
// setupFiles 先于测试模块加载，此处恢复 Node 原生实现。
import {
  TextDecoder as NodeTextDecoder,
  TextEncoder as NodeTextEncoder,
} from 'node:util';

globalThis.TextEncoder = NodeTextEncoder as unknown as typeof TextEncoder;
globalThis.TextDecoder = NodeTextDecoder as unknown as typeof TextDecoder;
