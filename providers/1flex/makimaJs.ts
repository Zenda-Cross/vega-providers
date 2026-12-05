// @ts-nocheck
// Pure-JS build of the embedded Viduki Makima WASM (generated with binaryen wasm2js).
// Used where WebAssembly is unavailable, such as the QuickJS provider sandbox in Vega Desktop/Web/TV.
export function createMakimaJsExports(): any {

  var bufferView;
  var base64ReverseLookup = new Uint8Array(123/*'z'+1*/);
  for (var i = 25; i >= 0; --i) {
    base64ReverseLookup[48+i] = 52+i; // '0-9'
    base64ReverseLookup[65+i] = i; // 'A-Z'
    base64ReverseLookup[97+i] = 26+i; // 'a-z'
  }
  base64ReverseLookup[43] = 62; // '+'
  base64ReverseLookup[47] = 63; // '/'
  /** @noinline Inlining this function would mean expanding the base64 string 4x times in the source code, which Closure seems to be happy to do. */
  function base64DecodeToExistingUint8Array(uint8Array, offset, b64) {
    var b1, b2, i = 0, j = offset, bLength = b64.length, end = offset + (bLength*3>>2) - (b64[bLength-2] == '=') - (b64[bLength-1] == '=');
    for (; i < bLength; i += 4) {
      b1 = base64ReverseLookup[b64.charCodeAt(i+1)];
      b2 = base64ReverseLookup[b64.charCodeAt(i+2)];
      uint8Array[j++] = base64ReverseLookup[b64.charCodeAt(i)] << 2 | b1 >> 4;
      if (j < end) uint8Array[j++] = b1 << 4 | b2 >> 2;
      if (j < end) uint8Array[j++] = b2 << 6 | base64ReverseLookup[b64.charCodeAt(i+3)];
    }
    return uint8Array;
  }
function initActiveSegments(imports) {
  base64DecodeToExistingUint8Array(bufferView, 1036, "HA==");
  base64DecodeToExistingUint8Array(bufferView, 1048, "AQ==");
  base64DecodeToExistingUint8Array(bufferView, 1068, "LA==");
  base64DecodeToExistingUint8Array(bufferView, 1080, "BQAAABAAAAAgBAAAIAQ=");
  base64DecodeToExistingUint8Array(bufferView, 1116, "LA==");
  base64DecodeToExistingUint8Array(bufferView, 1128, "AgAAABwAAABJAG4AdgBhAGwAaQBkACAAbABlAG4AZwB0AGg=");
  base64DecodeToExistingUint8Array(bufferView, 1164, "PA==");
  base64DecodeToExistingUint8Array(bufferView, 1176, "AgAAACYAAAB+AGwAaQBiAC8AYQByAHIAYQB5AGIAdQBmAGYAZQByAC4AdABz");
  base64DecodeToExistingUint8Array(bufferView, 1228, "PA==");
  base64DecodeToExistingUint8Array(bufferView, 1240, "AgAAACgAAABBAGwAbABvAGMAYQB0AGkAbwBuACAAdABvAG8AIABsAGEAcgBnAGU=");
  base64DecodeToExistingUint8Array(bufferView, 1292, "PA==");
  base64DecodeToExistingUint8Array(bufferView, 1304, "AgAAACAAAAB+AGwAaQBiAC8AcgB0AC8AaQB0AGMAbQBzAC4AdABz");
  base64DecodeToExistingUint8Array(bufferView, 1420, "PA==");
  base64DecodeToExistingUint8Array(bufferView, 1432, "AgAAACQAAABJAG4AZABlAHgAIABvAHUAdAAgAG8AZgAgAHIAYQBuAGcAZQ==");
  base64DecodeToExistingUint8Array(bufferView, 1484, "LA==");
  base64DecodeToExistingUint8Array(bufferView, 1496, "AgAAABQAAAB+AGwAaQBiAC8AcgB0AC4AdABz");
  base64DecodeToExistingUint8Array(bufferView, 1564, "PA==");
  base64DecodeToExistingUint8Array(bufferView, 1576, "AgAAAB4AAAB+AGwAaQBiAC8AcgB0AC8AdABsAHMAZgAuAHQAcw==");
  base64DecodeToExistingUint8Array(bufferView, 1628, "HAI=");
  base64DecodeToExistingUint8Array(bufferView, 1640, "AQAAAAACAAAsu50+S/Goqi5l3nlliT3VvsQAw0fYuI1zs040SlrO42J/n0eTbYQI/Tkp+H55tb5afxcHRmvH9Qbkd95NsGgLnoktCdSoz8YSXBENY2ubJ5iyqXEg2BPtEpgI0c/5oSf6Mwc0mf0T/xhYWFU1UOsUKhc+6xbB1dTFg0Jqeiw+A286JiTgbAcTxhTydmCppfzISi/k3a6jjAy/BlaK+eo0UtKj4K0wYWUGd9mCl2W1S8eSzIugmVZRmfwJMCD79szcwSA3o0Ied9iXtm8GyzSO9xNxZKNsliRiDlve2pQKBwZRy6B3irFfDzMDsoZvmIhq4YEXE3qHRLnObc6GLHGonyThoPnliJKM059SVjNrk/z8e3XKaM4/nFojmPiWp/0z0rSwRS0kxIT3yW23vyMzvbpMZoD4eIB3kM09qKTMJVWLNTmKRpmvt8jBULIszLBLbYr769Edo7lYnNYkGGb5svA4vsUqcrlAoqkeko914qa3mRfj07K2bVWl4qXFZlHPhr0EdssXXrklXXugmLmLLMBLrOY1cwg4jkY5/P3zMKcmZCDI1vBptt73+jVhYXqFc67j0w8NZnBl7mXD6eua6yQ7dVcOQ4bt/pwML8ETnw5FkAECjuprUUU6VdEAKstGQWKrRkWhIv0Jpwme/kBkzBUx2TZJJpT82osBDTkC2g==");
  base64DecodeToExistingUint8Array(bufferView, 2172, "LA==");
  base64DecodeToExistingUint8Array(bufferView, 2184, "BgAAABAAAABwBgAAcAYAAAACAAAAAg==");
  base64DecodeToExistingUint8Array(bufferView, 2220, "nA==");
  base64DecodeToExistingUint8Array(bufferView, 2232, "AQAAAIAAAABv7XtNZ17DWrLGYzW4enSX0ATv/luQIx5RVr7C+xCUE7AJtFTkJOXYxQK3QHvgJynh+P5u9uBtQvAYJjacHBui39Uw8Hj5rXq3bziiux+YF+eyn8R+ltsmzWsayO0zQiG8bANC/B6/fN7l0438wKrE1RUb00cWey0Rfx5BileeNw==");
  base64DecodeToExistingUint8Array(bufferView, 2380, "LA==");
  base64DecodeToExistingUint8Array(bufferView, 2392, "BgAAABAAAADACAAAwAgAAIAAAACA");
  base64DecodeToExistingUint8Array(bufferView, 2428, "HAI=");
  base64DecodeToExistingUint8Array(bufferView, 2440, "AQAAAAACAABfAAAA+gEAAJsAAAByAAAAzgAAAGYAAADJAAAAkgAAAHkAAABRAAAAiQEAADMAAACXAAAAnwEAAIMAAAAPAAAABQEAAG4BAAAmAAAAGwEAAHsAAABGAAAAJQAAAPoAAADMAAAAgwEAAJ0BAACrAQAAEwAAADEAAADcAQAASQAAAAkBAACmAAAA+AEAANEAAAABAAAAuQEAADcBAABBAAAABgEAAE0AAABHAAAALwEAAGIBAAAWAAAAMgAAAO8BAAAsAQAANAEAALUAAAAlAQAAGAEAACMBAAAmAQAASwAAACcBAADYAQAAwwEAANIAAADbAAAASwEAADwAAAAPAQAAZwEAAKMAAAATAQAAogAAACABAAAUAQAA0AAAANABAACBAQAAdAAAAIcBAACFAQAAKQEAAO0AAAB2AAAAaAEAAJwAAADzAQAAXAAAAO8AAAAXAQAAhAAAAI0BAACgAAAALQEAAPsBAACFAAAArAAAACIAAABZAQAAlQEAAJIBAAAhAQAAQwAAADQAAAA4AQAAvwAAAHwAAABhAQAAxQEAAN0AAAAuAAAAswAAAB4AAACQAAAAYAEAABYBAAD/AAAAjgEAANkBAACnAQAA0gEAACcAAAAaAAAA6gAAAD4AAAALAQAAzgEAACsBAAALAAAAvQAAALUBAACcAQAAaw==");
  base64DecodeToExistingUint8Array(bufferView, 2972, "LA==");
  base64DecodeToExistingUint8Array(bufferView, 2984, "BwAAABAAAACQCQAAkAkAAAACAACA");
  base64DecodeToExistingUint8Array(bufferView, 3020, "HAE=");
  base64DecodeToExistingUint8Array(bufferView, 3032, "AQAAAAABAACYL4pCkUQ3cc/7wLWl27XpW8JWOfER8Vmkgj+S1V4cq5iqB9gBW4MSvoUxJMN9DFV0Xb5y/rHegKcG3Jt08ZvBwWmb5IZHvu/GncEPzKEMJG8s6S2qhHRK3KmwXNqI+XZSUT6YbcYxqMgnA7DHf1m/8wvgxkeRp9VRY8oGZykpFIUKtyc4IRsu/G0sTRMNOFNUcwpluwpqdi7JwoGFLHKSoei/oktmGqhwi0vCo1FsxxnoktEkBpnWhTUO9HCgahAWwaQZCGw3Hkx3SCe1vLA0swwcOUqq2E5Pypxb828uaO6Cj3RvY6V4FHjIhAgCx4z6/76Q62xQpPej+b7yeHHG");
  base64DecodeToExistingUint8Array(bufferView, 3308, "LA==");
  base64DecodeToExistingUint8Array(bufferView, 3320, "CAAAABAAAADgCwAA4AsAAAABAABA");
  base64DecodeToExistingUint8Array(bufferView, 3356, "HAE=");
  base64DecodeToExistingUint8Array(bufferView, 3368, "AQAAAAABAABjfHd78mtvxTABZyv+16t2yoLJffpZR/Ct1KKvnKRywLf9kyY2P/fMNKXl8XHYMRUExyPDGJYFmgcSgOLrJ7J1CYMsGhtuWqBSO9azKeMvhFPRAO0g/LFbasu+OUpMWM/Q76r7Q00zhUX5An9QPJ+oUaNAj5KdOPW8ttohEP/z0s0ME+xfl0QXxKd+PWRdGXNggU/cIiqQiEbuuBTeXgvb4DI6CkkGJFzC06xikZXkeefIN22N1U6pbFb06mV6rgi6eCUuHKa0xujddB9LvYuKcD61ZkgD9g5hNVe5hsEdnuH4mBFp2Y6Umx6H6c5VKN+MoYkNv+ZCaEGZLQ+wVLsW");
  base64DecodeToExistingUint8Array(bufferView, 3644, "LA==");
  base64DecodeToExistingUint8Array(bufferView, 3656, "BgAAABAAAAAwDQAAMA0AAAABAAAAAQ==");
  base64DecodeToExistingUint8Array(bufferView, 3692, "HA==");
  base64DecodeToExistingUint8Array(bufferView, 3704, "AQAAAAsAAAAAAQIECBAgQIAbNg==");
  base64DecodeToExistingUint8Array(bufferView, 3724, "LA==");
  base64DecodeToExistingUint8Array(bufferView, 3736, "BgAAABAAAACADgAAgA4AAAsAAAAL");
  base64DecodeToExistingUint8Array(bufferView, 3772, "PA==");
  base64DecodeToExistingUint8Array(bufferView, 3784, "AgAAACoAAAB2AGkAZAB1AGsAaQA6AGYAcgBhAG0AZQAtAHAAZQByAG0AOgB2ADE=");
  base64DecodeToExistingUint8Array(bufferView, 3836, "LA==");
  base64DecodeToExistingUint8Array(bufferView, 3848, "AgAAABoAAAB+AGwAaQBiAC8AYQByAHIAYQB5AC4AdABz");
  base64DecodeToExistingUint8Array(bufferView, 3884, "HA==");
  base64DecodeToExistingUint8Array(bufferView, 3896, "AQ==");
  base64DecodeToExistingUint8Array(bufferView, 3916, "PA==");
  base64DecodeToExistingUint8Array(bufferView, 3928, "AgAAACQAAAB+AGwAaQBiAC8AdAB5AHAAZQBkAGEAcgByAGEAeQAuAHQAcw==");
  base64DecodeToExistingUint8Array(bufferView, 3980, "PA==");
  base64DecodeToExistingUint8Array(bufferView, 3992, "AgAAACwAAAB2AGkAZAB1AGsAaQA6AHAAZQBwAHAAZQByAC0AcABlAHIAbQA6AHYAMQ==");
  base64DecodeToExistingUint8Array(bufferView, 4044, "PA==");
  base64DecodeToExistingUint8Array(bufferView, 4056, "AgAAACYAAAB+AGwAaQBiAC8AcwB0AGEAdABpAGMAYQByAHIAYQB5AC4AdABz");
  base64DecodeToExistingUint8Array(bufferView, 4108, "PA==");
  base64DecodeToExistingUint8Array(bufferView, 4120, "AgAAACoAAAB2AGkAZAB1AGsAaQA6AHcAcgBhAHAALQBwAGUAcABwAGUAcgA6AHYAMQ==");
  base64DecodeToExistingUint8Array(bufferView, 4172, "LA==");
  base64DecodeToExistingUint8Array(bufferView, 4184, "AgAAABwAAAB2AGkAZAB1AGsAaQA6AHcAcgBhAHAAOgB2ADE=");
  base64DecodeToExistingUint8Array(bufferView, 4224, "CwAAACAAAAAgAAAAIAAAAAAAAABBAAAAAkEAAEIAAAACCQAAAgEAAAEBAAAkAQ==");
}
function wasm2js_trap() { throw new Error('abort'); }

  function wasm2js_memory_fill(dest, value, size) {
    dest = dest >>> 0;
    size = size >>> 0;
    if (dest + size > bufferView.length) throw "trap: invalid memory.fill";
    bufferView.fill(value, dest, dest + size);
  }
      
  function wasm2js_memory_copy(dest, source, size) {
    // TODO: traps on invalid things
    bufferView.copyWithin(dest, source, source + size);
  }
      
function asmFunc(imports) {
 var buffer = new ArrayBuffer(65536);
 var HEAP8 = new Int8Array(buffer);
 var HEAP16 = new Int16Array(buffer);
 var HEAP32 = new Int32Array(buffer);
 var HEAPU8 = new Uint8Array(buffer);
 var HEAPU16 = new Uint16Array(buffer);
 var HEAPU32 = new Uint32Array(buffer);
 var HEAPF32 = new Float32Array(buffer);
 var HEAPF64 = new Float64Array(buffer);
 var Math_imul = Math.imul;
 var Math_fround = Math.fround;
 var Math_abs = Math.abs;
 var Math_clz32 = Math.clz32;
 var Math_min = Math.min;
 var Math_max = Math.max;
 var Math_floor = Math.floor;
 var Math_ceil = Math.ceil;
 var Math_trunc = Math.trunc;
 var Math_sqrt = Math.sqrt;
 var env = imports.env;
 var fimport$0 = env.abort;
 var global$0 = 1088;
 var global$1 = 0;
 var global$2 = 0;
 var global$3 = 0;
 var global$4 = 0;
 var global$5 = 0;
 var global$6 = 0;
 var global$7 = 0;
 var global$8 = 0;
 var global$9 = 0;
 var global$10 = 0;
 var global$11 = 0;
 var global$12 = 0;
 var global$13 = 37040;
 function $0($0_1, $1_1) {
  global$13 = global$13 - 4 | 0;
  $4();
  HEAP32[global$13 >> 2] = 0;
  HEAP32[global$13 >> 2] = $0_1;
  if (HEAPU32[$0_1 + 8 >> 2] <= $1_1 >>> 0) {
   fimport$0(1440, 3936, 167, 45);
   wasm2js_trap();
  }
  HEAP32[global$13 >> 2] = $0_1;
  global$13 = global$13 + 4 | 0;
  return HEAPU8[$1_1 + HEAP32[$0_1 + 4 >> 2] | 0];
 }
 
 function $1($0_1, $1_1, $2_1) {
  global$13 = global$13 - 4 | 0;
  $4();
  HEAP32[global$13 >> 2] = 0;
  HEAP32[global$13 >> 2] = $0_1;
  if (HEAPU32[$0_1 + 8 >> 2] <= $1_1 >>> 0) {
   fimport$0(1440, 3936, 178, 45);
   wasm2js_trap();
  }
  HEAP32[global$13 >> 2] = $0_1;
  HEAP8[$1_1 + HEAP32[$0_1 + 4 >> 2] | 0] = $2_1;
  global$13 = global$13 + 4 | 0;
 }
 
 function $2($0_1) {
  global$13 = global$13 - 4 | 0;
  $4();
  HEAP32[global$13 >> 2] = 0;
  HEAP32[global$13 >> 2] = $0_1;
  global$13 = global$13 + 4 | 0;
  return HEAP32[$0_1 + 8 >> 2];
 }
 
 function $3($0_1) {
  return $45($0_1, 0, 4);
 }
 
 function $4() {
  if ((global$13 | 0) < 4272) {
   fimport$0(37072, 37120, 1, 1);
   wasm2js_trap();
  }
 }
 
 function $5($0_1, $1_1) {
  global$13 = global$13 - 4 | 0;
  $4();
  HEAP32[global$13 >> 2] = 0;
  HEAP32[global$13 >> 2] = $0_1;
  if ($28($0_1) >>> 0 <= $1_1 >>> 0) {
   fimport$0(1440, 4064, 78, 41);
   wasm2js_trap();
  }
  global$13 = global$13 + 4 | 0;
  return HEAP32[($1_1 << 2) + $0_1 >> 2];
 }
 
 function $6($0_1, $1_1, $2_1) {
  global$13 = global$13 - 4 | 0;
  $4();
  HEAP32[global$13 >> 2] = 0;
  HEAP32[global$13 >> 2] = $0_1;
  if ($28($0_1) >>> 0 <= $1_1 >>> 0) {
   fimport$0(1440, 4064, 93, 41);
   wasm2js_trap();
  }
  HEAP32[global$13 >> 2] = $0_1;
  HEAP32[($1_1 << 2) + $0_1 >> 2] = $2_1;
  global$13 = global$13 + 4 | 0;
 }
 
 function $7($0_1, $1_1) {
  var $2_1 = 0, $3_1 = 0, $4_1 = 0;
  global$13 = global$13 - 8 | 0;
  $4();
  $2_1 = global$13;
  HEAP32[$2_1 >> 2] = 0;
  HEAP32[$2_1 + 4 >> 2] = 0;
  $4_1 = global$13;
  $2_1 = $3($1_1);
  HEAP32[$4_1 >> 2] = $2_1;
  while (1) {
   if (($1_1 | 0) > ($3_1 | 0)) {
    HEAP32[global$13 + 4 >> 2] = $2_1;
    $1($2_1, $3_1, HEAPU8[$0_1 + $3_1 | 0]);
    $3_1 = $3_1 + 1 | 0;
    continue;
   }
   break;
  };
  global$13 = global$13 + 8 | 0;
  return $2_1;
 }
 
 function $8($0_1) {
  if (!$0_1) {
   return
  }
  $0_1 = $0_1 - 20 | 0;
  if (($12($0_1) | 0) == (global$8 | 0)) {
   $23($0_1);
   global$4 = global$4 + 1 | 0;
  }
 }
 
 function $9($0_1, $1_1) {
  global$13 = global$13 - 4 | 0;
  $4();
  HEAP32[global$13 >> 2] = 0;
  HEAP32[global$13 >> 2] = $0_1;
  if (HEAPU32[$0_1 + 12 >> 2] <= $1_1 >>> 0) {
   fimport$0(1440, 3856, 114, 42);
   wasm2js_trap();
  }
  HEAP32[global$13 >> 2] = $0_1;
  global$13 = global$13 + 4 | 0;
  return HEAPU8[$1_1 + HEAP32[$0_1 + 4 >> 2] | 0];
 }
 
 function $10($0_1) {
  return HEAP32[$0_1 + 4 >> 2] & -4;
 }
 
 function $11($0_1, $1_1) {
  var $2_1 = 0, $3_1 = 0, $4_1 = 0, $5_1 = 0, $6_1 = 0, wasm2js_i32$0 = 0, wasm2js_i32$1 = 0, wasm2js_i32$2 = 0;
  if ($0_1 >>> 0 >= 1073741804) {
   fimport$0(1248, 1312, 261, 31);
   wasm2js_trap();
  }
  if (global$1 >>> 0 >= global$2 >>> 0) {
   block : {
    $2_1 = 2048;
    while (1) {
     $4_1 = $2_1;
     __inlined_func$48 : {
      block3 : {
       switch (global$3 | 0) {
       case 0:
        global$3 = 1;
        global$4 = 0;
        $33();
        global$6 = global$7;
        $2_1 = global$4;
        break __inlined_func$48;
       case 1:
        $3_1 = !global$8;
        $2_1 = $10(global$6);
        while (1) {
         if ((global$7 | 0) != ($2_1 | 0)) {
          global$6 = $2_1;
          if (($12($2_1) | 0) != ($3_1 | 0)) {
           $35($2_1, $3_1);
           global$4 = 0;
           $24($2_1 + 20 | 0);
           $2_1 = global$4;
           break __inlined_func$48;
          }
          $2_1 = $10($2_1);
          continue;
         }
         break;
        };
        global$4 = 0;
        $33();
        if (($10(global$6) | 0) == (global$7 | 0)) {
         $2_1 = global$13;
         while (1) {
          if ($2_1 >>> 0 < 37040) {
           $8(HEAP32[$2_1 >> 2]);
           $2_1 = $2_1 + 4 | 0;
           continue;
          }
          break;
         };
         $2_1 = $10(global$6);
         while (1) {
          if ((global$7 | 0) != ($2_1 | 0)) {
           if (($12($2_1) | 0) != ($3_1 | 0)) {
            $35($2_1, $3_1);
            $24($2_1 + 20 | 0);
           }
           $2_1 = $10($2_1);
           continue;
          }
          break;
         };
         $2_1 = global$9;
         global$9 = global$7;
         global$7 = $2_1;
         global$8 = $3_1;
         global$6 = $10($2_1);
         global$3 = 2;
        }
        $2_1 = global$4;
        break __inlined_func$48;
       case 2:
        $2_1 = global$6;
        if (($2_1 | 0) != (global$7 | 0)) {
         global$6 = $10($2_1);
         $12($2_1);
         if ($2_1 >>> 0 < 37040) {
          HEAP32[$2_1 + 4 >> 2] = 0;
          HEAP32[$2_1 + 8 >> 2] = 0;
         } else {
          global$1 = global$1 - $37($2_1) | 0;
          $2_1 = $2_1 + 4 | 0;
          if ($2_1 >>> 0 >= 37040) {
           if (!global$10) {
            $31()
           }
           $3_1 = $2_1 - 4 | 0;
           HEAP32[$3_1 >> 2] = HEAP32[$3_1 >> 2] | 1;
           $21(global$10, $3_1);
          }
         }
         $2_1 = 10;
         break __inlined_func$48;
        }
        HEAP32[global$7 + 4 >> 2] = global$7;
        HEAP32[global$7 + 8 >> 2] = global$7;
        global$3 = 0;
        break;
       default:
        break block3;
       };
      }
      $2_1 = 0;
     }
     $2_1 = $4_1 - $2_1 | 0;
     if (!global$3) {
      global$2 = (global$1 << 1) + 1024 | 0;
      break block;
     }
     if (($2_1 | 0) > 0) {
      continue
     }
     break;
    };
    global$2 = global$1 + ((global$1 - global$2 >>> 0 < 1024) << 10) | 0;
   }
  }
  if (!global$10) {
   $31()
  }
  $4_1 = global$10;
  $2_1 = $0_1 + 16 | 0;
  if ($2_1 >>> 0 > 1073741820) {
   fimport$0(1248, 1584, 461, 29);
   wasm2js_trap();
  }
  $5_1 = $2_1 >>> 0 <= 12 ? 12 : ($2_1 + 19 & -16) - 4 | 0;
  $2_1 = $29($4_1, $5_1);
  if (!$2_1) {
   $3_1 = HEAP32[$4_1 + 1568 >> 2];
   $2_1 = __wasm_memory_size();
   $3_1 = 4 << (($3_1 | 0) != (($2_1 << 16) - 4 | 0));
   $3_1 = (((wasm2js_i32$0 = $30($5_1), wasm2js_i32$1 = $5_1, wasm2js_i32$2 = $5_1 >>> 0 >= 256, wasm2js_i32$2 ? wasm2js_i32$0 : wasm2js_i32$1) + $3_1 | 0) + 65535 & -65536) >>> 16 | 0;
   if ((__wasm_memory_grow((($2_1 | 0) > ($3_1 | 0) ? $2_1 : $3_1) | 0) | 0) < 0) {
    if ((__wasm_memory_grow($3_1 | 0) | 0) < 0) {
     wasm2js_trap()
    }
   }
   $3_1 = __wasm_memory_size();
   $6_1 = $2_1 << 16;
   $2_1 = $3_1;
   $32($4_1, $6_1, $2_1 << 16);
   $2_1 = $29($4_1, $5_1);
  }
  $20($4_1, $2_1);
  $3_1 = HEAP32[$2_1 >> 2];
  $6_1 = ($3_1 & -4) - $5_1 | 0;
  if ($6_1 >>> 0 >= 16) {
   HEAP32[$2_1 >> 2] = $3_1 & 2 | $5_1;
   $3_1 = $5_1 + ($2_1 + 4 | 0) | 0;
   HEAP32[$3_1 >> 2] = $6_1 - 4 | 1;
   $21($4_1, $3_1);
  } else {
   HEAP32[$2_1 >> 2] = $3_1 & -2;
   $4_1 = ($2_1 + 4 | 0) + (HEAP32[$2_1 >> 2] & -4) | 0;
   HEAP32[$4_1 >> 2] = HEAP32[$4_1 >> 2] & -3;
  }
  HEAP32[$2_1 + 12 >> 2] = $1_1;
  HEAP32[$2_1 + 16 >> 2] = $0_1;
  $36($2_1, global$9, global$8);
  global$1 = $37($2_1) + global$1 | 0;
  $1_1 = $2_1 + 20 | 0;
  wasm2js_memory_fill($1_1, 0, $0_1);
  return $1_1;
 }
 
 function $12($0_1) {
  return HEAP32[$0_1 + 4 >> 2] & 3;
 }
 
 function $13($0_1, $1_1, $2_1) {
  global$13 = global$13 - 4 | 0;
  $4();
  HEAP32[global$13 >> 2] = 0;
  HEAP32[global$13 >> 2] = $0_1;
  if (HEAP32[$0_1 + 8 >> 2] >>> 2 >>> 0 <= $1_1 >>> 0) {
   fimport$0(1440, 3936, 889, 64);
   wasm2js_trap();
  }
  HEAP32[global$13 >> 2] = $0_1;
  HEAP32[HEAP32[$0_1 + 4 >> 2] + ($1_1 << 2) >> 2] = $2_1;
  global$13 = global$13 + 4 | 0;
 }
 
 function $14($0_1, $1_1) {
  global$13 = global$13 - 4 | 0;
  $4();
  HEAP32[global$13 >> 2] = 0;
  HEAP32[global$13 >> 2] = $0_1;
  if (HEAP32[$0_1 + 8 >> 2] >>> 2 >>> 0 <= $1_1 >>> 0) {
   fimport$0(1440, 3936, 878, 64);
   wasm2js_trap();
  }
  HEAP32[global$13 >> 2] = $0_1;
  global$13 = global$13 + 4 | 0;
  return HEAP32[HEAP32[$0_1 + 4 >> 2] + ($1_1 << 2) >> 2];
 }
 
 function $15($0_1, $1_1) {
  global$13 = global$13 - 4 | 0;
  $4();
  HEAP32[global$13 >> 2] = 0;
  HEAP32[global$13 >> 2] = $0_1;
  global$13 = global$13 + 4 | 0;
  return HEAP32[($0_1 - 20 | 0) + 16 >> 2] >>> 1 >>> 0 <= $1_1 >>> 0 ? -1 : HEAPU16[($1_1 << 1) + $0_1 >> 1];
 }
 
 function $16($0_1, $1_1, $2_1, $3_1, $4_1) {
  var $5_1 = 0, $6_1 = 0, $7_1 = 0, $8_1 = 0, $9_1 = 0, $10_1 = 0, $11_1 = 0, $12_1 = 0, $13_1 = 0, $14_1 = 0, $15_1 = 0, $16_1 = 0, $17_1 = 0, $18_1 = 0, $19_1 = 0, $20_1 = 0, $21_1 = 0, $22_1 = 0, $23_1 = 0;
  global$13 = global$13 - 60 | 0;
  $4();
  wasm2js_memory_fill(global$13, 0, 60);
  HEAP32[global$13 >> 2] = $1_1;
  block1 : {
   block : {
    if (($2($1_1) | 0) != 12) {
     break block
    }
    HEAP32[global$13 >> 2] = $3_1;
    if (($2($3_1) | 0) != 16) {
     break block
    }
    HEAP32[global$13 >> 2] = $0_1;
    $21_1 = global$13;
    global$13 = global$13 - 12 | 0;
    $4();
    $6_1 = global$13;
    HEAP32[$6_1 >> 2] = 0;
    HEAP32[$6_1 + 4 >> 2] = 0;
    HEAP32[global$13 + 8 >> 2] = 0;
    $6_1 = global$13;
    $8_1 = $19(60);
    HEAP32[$6_1 >> 2] = $8_1;
    while (1) {
     if (($5_1 | 0) < 8) {
      HEAP32[global$13 + 4 >> 2] = $8_1;
      HEAP32[global$13 + 8 >> 2] = $0_1;
      $9_1 = $5_1 << 2;
      $6_1 = $0($0_1, $9_1) << 24;
      HEAP32[global$13 + 8 >> 2] = $0_1;
      $6_1 = $0($0_1, $9_1 + 1 | 0) << 16 | $6_1;
      HEAP32[global$13 + 8 >> 2] = $0_1;
      $6_1 = $0($0_1, $9_1 + 2 | 0) << 8 | $6_1;
      HEAP32[global$13 + 8 >> 2] = $0_1;
      $6($8_1, $5_1, $0($0_1, $9_1 + 3 | 0) | $6_1);
      $5_1 = $5_1 + 1 | 0;
      continue;
     }
     break;
    };
    $0_1 = 8;
    while (1) {
     if (($0_1 | 0) < 60) {
      HEAP32[global$13 + 4 >> 2] = $8_1;
      $5_1 = $5($8_1, $0_1 - 1 | 0);
      if ($0_1 & 7) {
       if ((($0_1 | 0) % 8 | 0) == 4) {
        HEAP32[global$13 + 4 >> 2] = 3664;
        $6_1 = $9(3664, $5_1 >>> 24 | 0) << 24;
        HEAP32[global$13 + 4 >> 2] = 3664;
        $6_1 = $9(3664, $5_1 >>> 16 & 255) << 16 | $6_1;
        HEAP32[global$13 + 4 >> 2] = 3664;
        $9_1 = $9(3664, $5_1 >>> 8 & 255) << 8 | $6_1;
        HEAP32[global$13 + 4 >> 2] = 3664;
        $5_1 = $9(3664, $5_1 & 255) | $9_1;
       }
      } else {
       HEAP32[global$13 + 4 >> 2] = 3664;
       $5_1 = $5_1 << 8 | $5_1 >>> 24;
       $6_1 = $9(3664, $5_1 >>> 24 | 0) << 24;
       HEAP32[global$13 + 4 >> 2] = 3664;
       $6_1 = $9(3664, $5_1 >>> 16 & 255) << 16 | $6_1;
       HEAP32[global$13 + 4 >> 2] = 3664;
       $9_1 = $9(3664, $5_1 >>> 8 & 255) << 8 | $6_1;
       HEAP32[global$13 + 4 >> 2] = 3664;
       $5_1 = $9(3664, $5_1 & 255);
       HEAP32[global$13 + 4 >> 2] = 3744;
       $5_1 = ($5_1 | $9_1) ^ $9(3744, ($0_1 | 0) / 8 | 0) << 24;
      }
      HEAP32[global$13 + 4 >> 2] = $8_1;
      HEAP32[global$13 + 8 >> 2] = $8_1;
      $6($8_1, $0_1, $5($8_1, $0_1 - 8 | 0) ^ $5_1);
      $0_1 = $0_1 + 1 | 0;
      continue;
     }
     break;
    };
    global$13 = global$13 + 12 | 0;
    $18_1 = $8_1;
    HEAP32[$21_1 + 4 >> 2] = $8_1;
    $5_1 = global$13;
    $0_1 = $3(16);
    HEAP32[$5_1 + 8 >> 2] = $0_1;
    $5_1 = global$13;
    $10_1 = $3(16);
    HEAP32[$5_1 + 12 >> 2] = $10_1;
    HEAP32[global$13 >> 2] = $8_1;
    HEAP32[global$13 + 16 >> 2] = $0_1;
    HEAP32[global$13 + 20 >> 2] = $10_1;
    $26($8_1, $0_1, $10_1);
    $0_1 = global$13;
    $11_1 = $3(16);
    HEAP32[$0_1 + 24 >> 2] = $11_1;
    while (1) {
     if (($7_1 | 0) < 12) {
      HEAP32[global$13 >> 2] = $11_1;
      HEAP32[global$13 + 16 >> 2] = $1_1;
      $1($11_1, $7_1, $0($1_1, $7_1));
      $7_1 = $7_1 + 1 | 0;
      continue;
     }
     break;
    };
    HEAP32[global$13 >> 2] = $11_1;
    $1($11_1, 15, 1);
    $1_1 = global$13;
    $0_1 = $3(16);
    HEAP32[$1_1 + 28 >> 2] = $0_1;
    HEAP32[global$13 >> 2] = $0_1;
    HEAP32[global$13 + 16 >> 2] = $10_1;
    HEAP32[global$13 + 20 >> 2] = $4_1;
    HEAP32[global$13 + 32 >> 2] = $4_1;
    $43($0_1, $10_1, $4_1, $2($4_1));
    HEAP32[global$13 >> 2] = $0_1;
    HEAP32[global$13 + 16 >> 2] = $10_1;
    HEAP32[global$13 + 20 >> 2] = $2_1;
    HEAP32[global$13 + 32 >> 2] = $2_1;
    $43($0_1, $10_1, $2_1, $2($2_1));
    $5_1 = global$13;
    $1_1 = $3(16);
    HEAP32[$5_1 + 36 >> 2] = $1_1;
    HEAP32[global$13 >> 2] = $4_1;
    $5_1 = $2($4_1);
    $4_1 = $5_1;
    $5_1 = $4_1 >> 31 << 3 | $4_1 >>> 29;
    $21_1 = $4_1 << 3;
    $6_1 = $5_1;
    HEAP32[global$13 >> 2] = $2_1;
    $4_1 = $2($2_1);
    $7_1 = $4_1;
    $4_1 = $4_1 >> 31 << 3 | $4_1 >>> 29;
    $22_1 = $7_1 << 3;
    $8_1 = $4_1;
    while (1) {
     if (($14_1 | 0) < 8) {
      HEAP32[global$13 >> 2] = $1_1;
      $7_1 = $14_1 << 3;
      $9_1 = $7_1;
      $4_1 = $6_1;
      $5_1 = $21_1;
      $12_1 = $7_1 & 31;
      $23_1 = 7 - $14_1 | 0;
      if (($7_1 & 63) >>> 0 >= 32) {
       $4_1 = $4_1 >>> $12_1 | 0
      } else {
       $4_1 = ((1 << $12_1) - 1 & $4_1) << 32 - $12_1 | $5_1 >>> $12_1
      }
      $1($1_1, $23_1, $4_1 & 255);
      HEAP32[global$13 >> 2] = $1_1;
      $7_1 = $8_1;
      $4_1 = $22_1;
      $12_1 = $9_1 & 31;
      $5_1 = 15 - $14_1 | 0;
      if (($9_1 & 63) >>> 0 >= 32) {
       $4_1 = $8_1 >>> $12_1 | 0
      } else {
       $4_1 = ((1 << $12_1) - 1 & $7_1) << 32 - $12_1 | $4_1 >>> $12_1
      }
      $1($1_1, $5_1, $4_1 & 255);
      $14_1 = $14_1 + 1 | 0;
      continue;
     }
     break;
    };
    while (1) {
     if (($15_1 | 0) < 16) {
      HEAP32[global$13 >> 2] = $0_1;
      HEAP32[global$13 + 16 >> 2] = $0_1;
      $4_1 = $0($0_1, $15_1);
      HEAP32[global$13 + 16 >> 2] = $1_1;
      $1($0_1, $15_1, $0($1_1, $15_1) ^ $4_1);
      $15_1 = $15_1 + 1 | 0;
      continue;
     }
     break;
    };
    HEAP32[global$13 >> 2] = $0_1;
    HEAP32[global$13 + 16 >> 2] = $10_1;
    $44($0_1, $10_1);
    $4_1 = global$13;
    $1_1 = $3(16);
    HEAP32[$4_1 + 40 >> 2] = $1_1;
    HEAP32[global$13 >> 2] = $18_1;
    HEAP32[global$13 + 16 >> 2] = $11_1;
    HEAP32[global$13 + 20 >> 2] = $1_1;
    $26($18_1, $11_1, $1_1);
    $5_1 = global$13;
    $4_1 = $3(16);
    HEAP32[$5_1 + 44 >> 2] = $4_1;
    while (1) {
     if (($16_1 | 0) < 16) {
      HEAP32[global$13 >> 2] = $4_1;
      HEAP32[global$13 + 16 >> 2] = $0_1;
      $7_1 = $0($0_1, $16_1);
      HEAP32[global$13 + 16 >> 2] = $1_1;
      $1($4_1, $16_1, ($0($1_1, $16_1) ^ $7_1) & 255);
      $16_1 = $16_1 + 1 | 0;
      continue;
     }
     break;
    };
    while (1) {
     if (($13_1 | 0) < 16) {
      HEAP32[global$13 >> 2] = $4_1;
      $0_1 = $0($4_1, $13_1);
      HEAP32[global$13 >> 2] = $3_1;
      $19_1 = $0($3_1, $13_1) ^ $0_1 | $19_1;
      $13_1 = $13_1 + 1 | 0;
      continue;
     }
     break;
    };
    if ($19_1 & 255) {
     break block
    }
    HEAP32[global$13 >> 2] = $2_1;
    $1_1 = global$13;
    $0_1 = $3($2($2_1));
    HEAP32[$1_1 + 48 >> 2] = $0_1;
    $1_1 = global$13;
    $3_1 = $3(16);
    HEAP32[$1_1 + 52 >> 2] = $3_1;
    while (1) {
     if (($20_1 | 0) < 16) {
      HEAP32[global$13 >> 2] = $3_1;
      HEAP32[global$13 + 16 >> 2] = $11_1;
      $1($3_1, $20_1, $0($11_1, $20_1));
      $20_1 = $20_1 + 1 | 0;
      continue;
     }
     break;
    };
    HEAP32[global$13 >> 2] = $3_1;
    $41($3_1);
    $1_1 = global$13;
    $4_1 = $3(16);
    HEAP32[$1_1 + 56 >> 2] = $4_1;
    while (1) {
     HEAP32[global$13 >> 2] = $2_1;
     if (($2($2_1) | 0) > ($17_1 | 0)) {
      HEAP32[global$13 >> 2] = $18_1;
      HEAP32[global$13 + 16 >> 2] = $3_1;
      HEAP32[global$13 + 20 >> 2] = $4_1;
      $26($18_1, $3_1, $4_1);
      HEAP32[global$13 >> 2] = $2_1;
      if (($2($2_1) - $17_1 | 0) >= 16) {
       $7_1 = 16
      } else {
       HEAP32[global$13 >> 2] = $2_1;
       $7_1 = $2($2_1) - $17_1 | 0;
      }
      $1_1 = 0;
      while (1) {
       if (($1_1 | 0) < ($7_1 | 0)) {
        HEAP32[global$13 >> 2] = $0_1;
        HEAP32[global$13 + 16 >> 2] = $2_1;
        $13_1 = $1_1 + $17_1 | 0;
        $19_1 = $0($2_1, $13_1);
        HEAP32[global$13 + 16 >> 2] = $4_1;
        $1($0_1, $13_1, ($0($4_1, $1_1) ^ $19_1) & 255);
        $1_1 = $1_1 + 1 | 0;
        continue;
       }
       break;
      };
      $17_1 = $17_1 + 16 | 0;
      HEAP32[global$13 >> 2] = $3_1;
      $41($3_1);
      continue;
     }
     break;
    };
    break block1;
   }
   $0_1 = 0;
  }
  global$13 = global$13 + 60 | 0;
  return $0_1;
 }
 
 function $17($0_1, $1_1, $2_1) {
  var $3_1 = 0;
  if (!$1_1) {
   return
  }
  $1_1 = $1_1 - 20 | 0;
  if (($12($1_1) | 0) == (global$8 | 0)) {
   $0_1 = $0_1 - 20 | 0;
   $3_1 = $12($0_1);
   if (($3_1 | 0) == (!global$8 | 0)) {
    $23($2_1 ? $0_1 : $1_1)
   } else {
    if ((global$3 | 0) == 1 & ($3_1 | 0) == 3) {
     $23($1_1)
    }
   }
  }
 }
 
 function $18($0_1) {
  var $1_1 = 0, $2_1 = 0, $3_1 = 0, $4_1 = 0, $5_1 = 0, $6_1 = 0, $7_1 = 0, $8_1 = 0, $9_1 = 0, $10_1 = 0, $11_1 = 0, $12_1 = 0, $13_1 = 0, $14_1 = 0, $15_1 = 0;
  global$13 = global$13 - 20 | 0;
  $4();
  wasm2js_memory_fill(global$13, 0, 20);
  $2_1 = global$13;
  $1_1 = $19(8);
  HEAP32[$2_1 >> 2] = $1_1;
  HEAP32[global$13 + 4 >> 2] = $1_1;
  $6($1_1, 0, 1779033703);
  HEAP32[global$13 + 4 >> 2] = $1_1;
  $6($1_1, 1, -1150833019);
  HEAP32[global$13 + 4 >> 2] = $1_1;
  $6($1_1, 2, 1013904242);
  HEAP32[global$13 + 4 >> 2] = $1_1;
  $6($1_1, 3, -1521486534);
  HEAP32[global$13 + 4 >> 2] = $1_1;
  $6($1_1, 4, 1359893119);
  HEAP32[global$13 + 4 >> 2] = $1_1;
  $6($1_1, 5, -1694144372);
  HEAP32[global$13 + 4 >> 2] = $1_1;
  $6($1_1, 6, 528734635);
  HEAP32[global$13 + 4 >> 2] = $1_1;
  $6($1_1, 7, 1541459225);
  HEAP32[global$13 + 4 >> 2] = $0_1;
  $2_1 = $2($0_1);
  $3_1 = $2_1;
  $2_1 = $2_1 >> 31 << 3 | $2_1 >>> 29;
  $4_1 = $3_1 << 3;
  HEAP32[global$13 + 4 >> 2] = $0_1;
  if ((($2($0_1) | 0) % 64 | 0) < 56) {
   HEAP32[global$13 + 4 >> 2] = $0_1;
   $7_1 = 64 - (($2($0_1) | 0) % 64 | 0) | 0;
  } else {
   HEAP32[global$13 + 4 >> 2] = $0_1;
   $7_1 = 128 - (($2($0_1) | 0) % 64 | 0) | 0;
  }
  HEAP32[global$13 + 4 >> 2] = $0_1;
  $3_1 = global$13;
  $7_1 = $3($2($0_1) + $7_1 | 0);
  HEAP32[$3_1 + 8 >> 2] = $7_1;
  while (1) {
   HEAP32[global$13 + 4 >> 2] = $0_1;
   if (($2($0_1) | 0) > ($6_1 | 0)) {
    HEAP32[global$13 + 4 >> 2] = $7_1;
    HEAP32[global$13 + 12 >> 2] = $0_1;
    $1($7_1, $6_1, $0($0_1, $6_1));
    $6_1 = $6_1 + 1 | 0;
    continue;
   }
   break;
  };
  HEAP32[global$13 + 4 >> 2] = $7_1;
  HEAP32[global$13 + 12 >> 2] = $0_1;
  $1($7_1, $2($0_1), 128);
  while (1) {
   if (($8_1 | 0) < 8) {
    HEAP32[global$13 + 4 >> 2] = $7_1;
    HEAP32[global$13 + 12 >> 2] = $7_1;
    $0_1 = ($2($7_1) - 1 | 0) - $8_1 | 0;
    $3_1 = $8_1 << 3;
    $6_1 = $3_1 & 31;
    if (($3_1 & 63) >>> 0 >= 32) {
     $3_1 = $2_1 >>> $6_1 | 0
    } else {
     $3_1 = ((1 << $6_1) - 1 & $2_1) << 32 - $6_1 | $4_1 >>> $6_1
    }
    $1($7_1, $0_1, $3_1 & 255);
    $8_1 = $8_1 + 1 | 0;
    continue;
   }
   break;
  };
  while (1) {
   HEAP32[global$13 + 4 >> 2] = $7_1;
   if (($2($7_1) | 0) > ($14_1 | 0)) {
    HEAP32[global$13 + 4 >> 2] = $1_1;
    HEAP32[global$13 + 12 >> 2] = $7_1;
    $2_1 = $7_1;
    $0_1 = $14_1;
    $3_1 = 0;
    $12_1 = 0;
    global$13 = global$13 - 12 | 0;
    $4();
    $4_1 = global$13;
    HEAP32[$4_1 >> 2] = 0;
    HEAP32[$4_1 + 4 >> 2] = 0;
    HEAP32[global$13 + 8 >> 2] = 0;
    $4_1 = global$13;
    $5_1 = $19(64);
    HEAP32[$4_1 >> 2] = $5_1;
    while (1) {
     if (($3_1 | 0) < 16) {
      HEAP32[global$13 + 4 >> 2] = $5_1;
      HEAP32[global$13 + 8 >> 2] = $2_1;
      $8_1 = ($3_1 << 2) + $0_1 | 0;
      $4_1 = $0($2_1, $8_1) << 24;
      HEAP32[global$13 + 8 >> 2] = $2_1;
      $4_1 = $0($2_1, $8_1 + 1 | 0) << 16 | $4_1;
      HEAP32[global$13 + 8 >> 2] = $2_1;
      $4_1 = $0($2_1, $8_1 + 2 | 0) << 8 | $4_1;
      HEAP32[global$13 + 8 >> 2] = $2_1;
      $6($5_1, $3_1, $0($2_1, $8_1 + 3 | 0) | $4_1);
      $3_1 = $3_1 + 1 | 0;
      continue;
     }
     break;
    };
    $3_1 = 16;
    while (1) {
     if (($3_1 | 0) < 64) {
      HEAP32[global$13 + 4 >> 2] = $5_1;
      $4_1 = $3_1 - 15 | 0;
      $0_1 = $5($5_1, $4_1);
      HEAP32[global$13 + 4 >> 2] = $5_1;
      $2_1 = $5($5_1, $4_1);
      HEAP32[global$13 + 4 >> 2] = $5_1;
      $8_1 = ($0_1 << 25 | $0_1 >>> 7) ^ ($2_1 << 14 | $2_1 >>> 18) ^ $5($5_1, $4_1) >>> 3;
      HEAP32[global$13 + 4 >> 2] = $5_1;
      $4_1 = $3_1 - 2 | 0;
      $0_1 = $5($5_1, $4_1);
      HEAP32[global$13 + 4 >> 2] = $5_1;
      $2_1 = $5($5_1, $4_1);
      HEAP32[global$13 + 4 >> 2] = $5_1;
      $0_1 = ($0_1 << 15 | $0_1 >>> 17) ^ ($2_1 << 13 | $2_1 >>> 19) ^ $5($5_1, $4_1) >>> 10;
      HEAP32[global$13 + 4 >> 2] = $5_1;
      HEAP32[global$13 + 8 >> 2] = $5_1;
      $2_1 = $5($5_1, $3_1 - 16 | 0) + $8_1 | 0;
      HEAP32[global$13 + 8 >> 2] = $5_1;
      $6($5_1, $3_1, $0_1 + ($5($5_1, $3_1 - 7 | 0) + $2_1 | 0) | 0);
      $3_1 = $3_1 + 1 | 0;
      continue;
     }
     break;
    };
    HEAP32[global$13 + 4 >> 2] = $1_1;
    $9_1 = $5($1_1, 0);
    HEAP32[global$13 + 4 >> 2] = $1_1;
    $3_1 = $5($1_1, 1);
    HEAP32[global$13 + 4 >> 2] = $1_1;
    $4_1 = $5($1_1, 2);
    HEAP32[global$13 + 4 >> 2] = $1_1;
    $6_1 = $5($1_1, 3);
    HEAP32[global$13 + 4 >> 2] = $1_1;
    $10_1 = $5($1_1, 4);
    HEAP32[global$13 + 4 >> 2] = $1_1;
    $0_1 = $5($1_1, 5);
    HEAP32[global$13 + 4 >> 2] = $1_1;
    $2_1 = $5($1_1, 6);
    HEAP32[global$13 + 4 >> 2] = $1_1;
    $8_1 = $5($1_1, 7);
    while (1) {
     if (($12_1 | 0) < 64) {
      HEAP32[global$13 + 4 >> 2] = 3328;
      global$13 = global$13 - 4 | 0;
      $4();
      HEAP32[global$13 >> 2] = 0;
      HEAP32[global$13 >> 2] = 3328;
      if (HEAPU32[835] <= $12_1 >>> 0) {
       fimport$0(1440, 3856, 114, 42);
       wasm2js_trap();
      }
      HEAP32[global$13 >> 2] = 3328;
      $13_1 = HEAP32[HEAP32[833] + ($12_1 << 2) >> 2];
      global$13 = global$13 + 4 | 0;
      HEAP32[global$13 + 4 >> 2] = $5_1;
      $13_1 = $5($5_1, $12_1) + ($13_1 + (($8_1 + (($10_1 << 7 | $10_1 >>> 25) ^ (($10_1 << 26 | $10_1 >>> 6) ^ ($10_1 << 21 | $10_1 >>> 11))) | 0) + ($0_1 & $10_1 ^ $2_1 & ($10_1 ^ -1)) | 0) | 0) | 0;
      $15_1 = (($9_1 << 10 | $9_1 >>> 22) ^ (($9_1 << 30 | $9_1 >>> 2) ^ ($9_1 << 19 | $9_1 >>> 13))) + ($3_1 & $4_1 ^ ($3_1 & $9_1 ^ $4_1 & $9_1)) | 0;
      $8_1 = $2_1;
      $2_1 = $0_1;
      $0_1 = $10_1;
      $10_1 = $6_1 + $13_1 | 0;
      $6_1 = $4_1;
      $4_1 = $3_1;
      $3_1 = $9_1;
      $9_1 = $13_1 + $15_1 | 0;
      $12_1 = $12_1 + 1 | 0;
      continue;
     }
     break;
    };
    HEAP32[global$13 + 4 >> 2] = $1_1;
    HEAP32[global$13 + 8 >> 2] = $1_1;
    $6($1_1, 0, $5($1_1, 0) + $9_1 | 0);
    HEAP32[global$13 + 4 >> 2] = $1_1;
    HEAP32[global$13 + 8 >> 2] = $1_1;
    $6($1_1, 1, $5($1_1, 1) + $3_1 | 0);
    HEAP32[global$13 + 4 >> 2] = $1_1;
    HEAP32[global$13 + 8 >> 2] = $1_1;
    $6($1_1, 2, $5($1_1, 2) + $4_1 | 0);
    HEAP32[global$13 + 4 >> 2] = $1_1;
    HEAP32[global$13 + 8 >> 2] = $1_1;
    $6($1_1, 3, $5($1_1, 3) + $6_1 | 0);
    HEAP32[global$13 + 4 >> 2] = $1_1;
    HEAP32[global$13 + 8 >> 2] = $1_1;
    $6($1_1, 4, $5($1_1, 4) + $10_1 | 0);
    HEAP32[global$13 + 4 >> 2] = $1_1;
    HEAP32[global$13 + 8 >> 2] = $1_1;
    $6($1_1, 5, $5($1_1, 5) + $0_1 | 0);
    HEAP32[global$13 + 4 >> 2] = $1_1;
    HEAP32[global$13 + 8 >> 2] = $1_1;
    $6($1_1, 6, $5($1_1, 6) + $2_1 | 0);
    HEAP32[global$13 + 4 >> 2] = $1_1;
    HEAP32[global$13 + 8 >> 2] = $1_1;
    $6($1_1, 7, $5($1_1, 7) + $8_1 | 0);
    global$13 = global$13 + 12 | 0;
    $14_1 = $14_1 - -64 | 0;
    continue;
   }
   break;
  };
  $2_1 = global$13;
  $0_1 = $3(32);
  HEAP32[$2_1 + 16 >> 2] = $0_1;
  while (1) {
   if (($11_1 | 0) < 8) {
    HEAP32[global$13 + 4 >> 2] = $0_1;
    HEAP32[global$13 + 12 >> 2] = $1_1;
    $6_1 = $11_1 << 2;
    $1($0_1, $6_1, $5($1_1, $11_1) >>> 24 | 0);
    HEAP32[global$13 + 4 >> 2] = $0_1;
    HEAP32[global$13 + 12 >> 2] = $1_1;
    $1($0_1, $6_1 + 1 | 0, $5($1_1, $11_1) >>> 16 & 255);
    HEAP32[global$13 + 4 >> 2] = $0_1;
    HEAP32[global$13 + 12 >> 2] = $1_1;
    $1($0_1, $6_1 + 2 | 0, $5($1_1, $11_1) >>> 8 & 255);
    HEAP32[global$13 + 4 >> 2] = $0_1;
    HEAP32[global$13 + 12 >> 2] = $1_1;
    $1($0_1, $6_1 + 3 | 0, $5($1_1, $11_1) & 255);
    $11_1 = $11_1 + 1 | 0;
    continue;
   }
   break;
  };
  global$13 = global$13 + 20 | 0;
  return $0_1;
 }
 
 function $19($0_1) {
  var $1_1 = 0;
  global$13 = global$13 - 4 | 0;
  $4();
  HEAP32[global$13 >> 2] = 0;
  if ($0_1 >>> 0 > 268435455) {
   fimport$0(1136, 4064, 51, 60);
   wasm2js_trap();
  }
  $1_1 = global$13;
  $0_1 = $11($0_1 << 2, 10);
  HEAP32[$1_1 >> 2] = $0_1;
  global$13 = global$13 + 4 | 0;
  return $0_1;
 }
 
 function $20($0_1, $1_1) {
  var $2_1 = 0, $3_1 = 0, $4_1 = 0, $5_1 = 0, wasm2js_i32$0 = 0, wasm2js_i32$1 = 0;
  $2_1 = HEAP32[$1_1 >> 2] & -4;
  if ($2_1 >>> 0 < 256) {
   $3_1 = $2_1 >>> 4 | 0
  } else {
   $2_1 = $2_1 >>> 0 >= 1073741820 ? 1073741820 : $2_1;
   $3_1 = 31 - Math_clz32($2_1) | 0;
   $5_1 = $3_1 - 7 | 0;
   $3_1 = $2_1 >>> $3_1 - 4 ^ 16;
  }
  $4_1 = HEAP32[$1_1 + 8 >> 2];
  $2_1 = HEAP32[$1_1 + 4 >> 2];
  if ($2_1) {
   HEAP32[$2_1 + 8 >> 2] = $4_1
  }
  if ($4_1) {
   HEAP32[$4_1 + 4 >> 2] = $2_1
  }
  $2_1 = $1_1;
  $1_1 = ($3_1 + ($5_1 << 4) << 2) + $0_1 | 0;
  if (($2_1 | 0) == HEAP32[$1_1 + 96 >> 2]) {
   HEAP32[$1_1 + 96 >> 2] = $4_1;
   if (!$4_1) {
    $1_1 = ($5_1 << 2) + $0_1 | 0;
    $2_1 = HEAP32[$1_1 + 4 >> 2] & __wasm_rotl_i32($3_1);
    HEAP32[$1_1 + 4 >> 2] = $2_1;
    if (!$2_1) {
     (wasm2js_i32$0 = $0_1, wasm2js_i32$1 = HEAP32[$0_1 >> 2] & __wasm_rotl_i32($5_1)), HEAP32[wasm2js_i32$0 >> 2] = wasm2js_i32$1
    }
   }
  }
 }
 
 function $21($0_1, $1_1) {
  var $2_1 = 0, $3_1 = 0, $4_1 = 0, $5_1 = 0, $6_1 = 0;
  $3_1 = HEAP32[$1_1 >> 2];
  $4_1 = ($1_1 + 4 | 0) + (HEAP32[$1_1 >> 2] & -4) | 0;
  $2_1 = HEAP32[$4_1 >> 2];
  if ($2_1 & 1) {
   $20($0_1, $4_1);
   $3_1 = ($3_1 + 4 | 0) + ($2_1 & -4) | 0;
   HEAP32[$1_1 >> 2] = $3_1;
   $4_1 = ($1_1 + 4 | 0) + (HEAP32[$1_1 >> 2] & -4) | 0;
   $2_1 = HEAP32[$4_1 >> 2];
  }
  if ($3_1 & 2) {
   $1_1 = HEAP32[$1_1 - 4 >> 2];
   $6_1 = HEAP32[$1_1 >> 2];
   $20($0_1, $1_1);
   $3_1 = ($6_1 + 4 | 0) + ($3_1 & -4) | 0;
   HEAP32[$1_1 >> 2] = $3_1;
  }
  HEAP32[$4_1 >> 2] = $2_1 | 2;
  HEAP32[$4_1 - 4 >> 2] = $1_1;
  $2_1 = $3_1 & -4;
  if ($2_1 >>> 0 < 256) {
   $2_1 = $2_1 >>> 4 | 0
  } else {
   $2_1 = $2_1 >>> 0 >= 1073741820 ? 1073741820 : $2_1;
   $3_1 = 31 - Math_clz32($2_1) | 0;
   $5_1 = $3_1 - 7 | 0;
   $2_1 = $2_1 >>> $3_1 - 4 ^ 16;
  }
  $3_1 = HEAP32[(($2_1 + ($5_1 << 4) << 2) + $0_1 | 0) + 96 >> 2];
  HEAP32[$1_1 + 4 >> 2] = 0;
  HEAP32[$1_1 + 8 >> 2] = $3_1;
  if ($3_1) {
   HEAP32[$3_1 + 4 >> 2] = $1_1
  }
  HEAP32[(($2_1 + ($5_1 << 4) << 2) + $0_1 | 0) + 96 >> 2] = $1_1;
  HEAP32[$0_1 >> 2] = HEAP32[$0_1 >> 2] | 1 << $5_1;
  $0_1 = ($5_1 << 2) + $0_1 | 0;
  HEAP32[$0_1 + 4 >> 2] = HEAP32[$0_1 + 4 >> 2] | 1 << $2_1;
 }
 
 function $22($0_1) {
  HEAP32[$0_1 + 4 >> 2] = $0_1;
  HEAP32[$0_1 + 8 >> 2] = $0_1;
  return $0_1;
 }
 
 function $23($0_1) {
  var $1_1 = 0, $2_1 = 0;
  if ((global$6 | 0) == ($0_1 | 0)) {
   global$6 = HEAP32[$0_1 + 8 >> 2]
  }
  $2_1 = $10($0_1);
  if ($2_1) {
   $1_1 = HEAP32[$0_1 + 8 >> 2];
   HEAP32[$2_1 + 8 >> 2] = $1_1;
   $34($1_1, $2_1);
  }
  $2_1 = global$7;
  $1_1 = HEAP32[$0_1 + 12 >> 2];
  if ($1_1 >>> 0 <= 2) {
   $1_1 = 1
  } else {
   if (HEAPU32[1056] < $1_1 >>> 0) {
    fimport$0(1440, 1504, 21, 28);
    wasm2js_trap();
   }
   $1_1 = HEAP32[($1_1 << 2) + 4228 >> 2] & 32;
  }
  $36($0_1, $2_1, $1_1 ? !global$8 : 2);
 }
 
 function $24($0_1) {
  var $1_1 = 0, $2_1 = 0, $3_1 = 0;
  block8 : {
   block3 : {
    switch (HEAP32[$0_1 - 8 >> 2]) {
    case 0:
     return;
    case 1:
     return;
    case 2:
     return;
    case 5:
     global$13 = global$13 - 4 | 0;
     $4();
     HEAP32[global$13 >> 2] = 0;
     HEAP32[global$13 >> 2] = $0_1;
     $1_1 = HEAP32[$0_1 + 4 >> 2];
     HEAP32[global$13 >> 2] = $0_1;
     $3_1 = (HEAP32[$0_1 + 12 >> 2] << 2) + $1_1 | 0;
     while (1) {
      if ($1_1 >>> 0 < $3_1 >>> 0) {
       $2_1 = HEAP32[$1_1 >> 2];
       if ($2_1) {
        $8($2_1)
       }
       $1_1 = $1_1 + 4 | 0;
       continue;
      }
      break;
     };
     break block8;
    case 10:
     return;
    default:
     wasm2js_trap();
    case 6:
    case 7:
    case 8:
     global$13 = global$13 - 4 | 0;
     $4();
     HEAP32[global$13 >> 2] = 0;
     break block8;
    case 3:
    case 4:
    case 9:
     break block3;
    };
   }
   $8(HEAP32[$0_1 >> 2]);
   return;
  }
  HEAP32[global$13 >> 2] = $0_1;
  $8(HEAP32[$0_1 >> 2]);
  global$13 = global$13 + 4 | 0;
 }
 
 function $25($0_1, $1_1, $2_1) {
  var $3_1 = 0, $4_1 = 0, $5_1 = 0, $6_1 = 0, $7_1 = 0, $8_1 = 0;
  global$13 = global$13 - 24 | 0;
  $4();
  wasm2js_memory_fill(global$13, 0, 24);
  HEAP32[global$13 >> 2] = $1_1;
  HEAP32[global$13 + 4 >> 2] = $0_1;
  $3_1 = global$13;
  $6_1 = $42($1_1, $0_1);
  HEAP32[$3_1 + 8 >> 2] = $6_1;
  $0_1 = global$13;
  $4_1 = $3(32);
  HEAP32[$0_1 + 12 >> 2] = $4_1;
  $1_1 = global$13;
  $0_1 = $3(0);
  HEAP32[$1_1 + 16 >> 2] = $0_1;
  $7_1 = 1;
  while (1) {
   if (($5_1 | 0) < 32) {
    HEAP32[global$13 >> 2] = $0_1;
    $1_1 = global$13;
    $3_1 = $2($0_1);
    HEAP32[global$13 >> 2] = $2_1;
    $3_1 = $3(($2($2_1) + $3_1 | 0) + 1 | 0);
    HEAP32[$1_1 + 20 >> 2] = $3_1;
    $1_1 = 0;
    while (1) {
     HEAP32[global$13 >> 2] = $0_1;
     if (($2($0_1) | 0) > ($1_1 | 0)) {
      HEAP32[global$13 >> 2] = $3_1;
      HEAP32[global$13 + 4 >> 2] = $0_1;
      $1($3_1, $1_1, $0($0_1, $1_1));
      $1_1 = $1_1 + 1 | 0;
      continue;
     }
     break;
    };
    $1_1 = 0;
    while (1) {
     HEAP32[global$13 >> 2] = $2_1;
     if (($2($2_1) | 0) > ($1_1 | 0)) {
      HEAP32[global$13 >> 2] = $3_1;
      HEAP32[global$13 + 4 >> 2] = $0_1;
      $8_1 = $2($0_1);
      HEAP32[global$13 + 4 >> 2] = $2_1;
      $1($3_1, $1_1 + $8_1 | 0, $0($2_1, $1_1));
      $1_1 = $1_1 + 1 | 0;
      continue;
     }
     break;
    };
    HEAP32[global$13 >> 2] = $3_1;
    HEAP32[global$13 + 4 >> 2] = $3_1;
    $1($3_1, $2($3_1) - 1 | 0, $7_1 & 255);
    HEAP32[global$13 >> 2] = $6_1;
    HEAP32[global$13 + 4 >> 2] = $3_1;
    $1_1 = global$13;
    $0_1 = $42($6_1, $3_1);
    HEAP32[$1_1 + 16 >> 2] = $0_1;
    HEAP32[global$13 >> 2] = $0_1;
    $3_1 = ~~Math_min(+($2($0_1) | 0), +(32 - $5_1 | 0));
    $1_1 = 0;
    while (1) {
     if (($1_1 | 0) < ($3_1 | 0)) {
      HEAP32[global$13 >> 2] = $4_1;
      HEAP32[global$13 + 4 >> 2] = $0_1;
      $1($4_1, $1_1 + $5_1 | 0, $0($0_1, $1_1));
      $1_1 = $1_1 + 1 | 0;
      continue;
     }
     break;
    };
    $5_1 = $3_1 + $5_1 | 0;
    $7_1 = $7_1 + 1 | 0;
    continue;
   }
   break;
  };
  global$13 = global$13 + 24 | 0;
  return $4_1;
 }
 
 function $26($0_1, $1_1, $2_1) {
  var $3_1 = 0, $4_1 = 0, $5_1 = 0, $6_1 = 0, $7_1 = 0, $8_1 = 0, $9_1 = 0, $10_1 = 0, $11_1 = 0, $12_1 = 0, $13_1 = 0, $14_1 = 0;
  global$13 = global$13 - 16 | 0;
  $4();
  $3_1 = global$13;
  HEAP32[$3_1 >> 2] = 0;
  HEAP32[$3_1 + 4 >> 2] = 0;
  $3_1 = global$13;
  HEAP32[$3_1 + 8 >> 2] = 0;
  HEAP32[$3_1 + 12 >> 2] = 0;
  $4_1 = global$13;
  $3_1 = $3(16);
  HEAP32[$4_1 >> 2] = $3_1;
  while (1) {
   if (($6_1 | 0) < 16) {
    HEAP32[global$13 + 4 >> 2] = $3_1;
    HEAP32[global$13 + 8 >> 2] = $1_1;
    $1($3_1, $6_1, $0($1_1, $6_1));
    $6_1 = $6_1 + 1 | 0;
    continue;
   }
   break;
  };
  $1_1 = 0;
  while (1) {
   if (($1_1 | 0) < 4) {
    HEAP32[global$13 + 4 >> 2] = $0_1;
    $6_1 = $5($0_1, $1_1);
    HEAP32[global$13 + 4 >> 2] = $3_1;
    HEAP32[global$13 + 8 >> 2] = $3_1;
    $4_1 = $1_1 << 2;
    $1($3_1, $4_1, $0($3_1, $4_1) ^ $6_1 >>> 24);
    HEAP32[global$13 + 4 >> 2] = $3_1;
    HEAP32[global$13 + 8 >> 2] = $3_1;
    $5_1 = $4_1 + 1 | 0;
    $1($3_1, $5_1, $0($3_1, $5_1) ^ $6_1 >>> 16);
    HEAP32[global$13 + 4 >> 2] = $3_1;
    HEAP32[global$13 + 8 >> 2] = $3_1;
    $5_1 = $4_1 + 2 | 0;
    $1($3_1, $5_1, $0($3_1, $5_1) ^ $6_1 >>> 8);
    HEAP32[global$13 + 4 >> 2] = $3_1;
    HEAP32[global$13 + 8 >> 2] = $3_1;
    $4_1 = $4_1 + 3 | 0;
    $1($3_1, $4_1, $0($3_1, $4_1) ^ $6_1);
    $1_1 = $1_1 + 1 | 0;
    continue;
   }
   break;
  };
  $6_1 = 1;
  while (1) {
   if (($6_1 | 0) <= 14) {
    $1_1 = 0;
    while (1) {
     if (($1_1 | 0) < 16) {
      HEAP32[global$13 + 4 >> 2] = $3_1;
      HEAP32[global$13 + 8 >> 2] = 3664;
      HEAP32[global$13 + 12 >> 2] = $3_1;
      $1($3_1, $1_1, $9(3664, $0($3_1, $1_1)));
      $1_1 = $1_1 + 1 | 0;
      continue;
     }
     break;
    };
    HEAP32[global$13 + 4 >> 2] = $3_1;
    $1_1 = $0($3_1, 1);
    HEAP32[global$13 + 4 >> 2] = $3_1;
    HEAP32[global$13 + 8 >> 2] = $3_1;
    $1($3_1, 1, $0($3_1, 5));
    HEAP32[global$13 + 4 >> 2] = $3_1;
    HEAP32[global$13 + 8 >> 2] = $3_1;
    $1($3_1, 5, $0($3_1, 9));
    HEAP32[global$13 + 4 >> 2] = $3_1;
    HEAP32[global$13 + 8 >> 2] = $3_1;
    $1($3_1, 9, $0($3_1, 13));
    HEAP32[global$13 + 4 >> 2] = $3_1;
    $1($3_1, 13, $1_1);
    HEAP32[global$13 + 4 >> 2] = $3_1;
    $1_1 = $0($3_1, 2);
    HEAP32[global$13 + 4 >> 2] = $3_1;
    $4_1 = $0($3_1, 6);
    HEAP32[global$13 + 4 >> 2] = $3_1;
    HEAP32[global$13 + 8 >> 2] = $3_1;
    $1($3_1, 2, $0($3_1, 10));
    HEAP32[global$13 + 4 >> 2] = $3_1;
    HEAP32[global$13 + 8 >> 2] = $3_1;
    $1($3_1, 6, $0($3_1, 14));
    HEAP32[global$13 + 4 >> 2] = $3_1;
    $1($3_1, 10, $1_1);
    HEAP32[global$13 + 4 >> 2] = $3_1;
    $1($3_1, 14, $4_1);
    HEAP32[global$13 + 4 >> 2] = $3_1;
    $1_1 = $0($3_1, 15);
    HEAP32[global$13 + 4 >> 2] = $3_1;
    HEAP32[global$13 + 8 >> 2] = $3_1;
    $1($3_1, 15, $0($3_1, 11));
    HEAP32[global$13 + 4 >> 2] = $3_1;
    HEAP32[global$13 + 8 >> 2] = $3_1;
    $1($3_1, 11, $0($3_1, 7));
    HEAP32[global$13 + 4 >> 2] = $3_1;
    HEAP32[global$13 + 8 >> 2] = $3_1;
    $1($3_1, 7, $0($3_1, 3));
    HEAP32[global$13 + 4 >> 2] = $3_1;
    $1($3_1, 3, $1_1);
    if (($6_1 | 0) < 14) {
     $1_1 = 0;
     while (1) {
      if (($1_1 | 0) < 4) {
       HEAP32[global$13 + 4 >> 2] = $3_1;
       $8_1 = $1_1 << 2;
       $12_1 = $0($3_1, $8_1);
       HEAP32[global$13 + 4 >> 2] = $3_1;
       $4_1 = $8_1 + 1 | 0;
       $13_1 = $0($3_1, $4_1);
       HEAP32[global$13 + 4 >> 2] = $3_1;
       $5_1 = $8_1 + 2 | 0;
       $9_1 = $0($3_1, $5_1);
       HEAP32[global$13 + 4 >> 2] = $3_1;
       $7_1 = $8_1 + 3 | 0;
       $10_1 = $0($3_1, $7_1);
       $14_1 = $12_1 ^ $13_1;
       $11_1 = $10_1 ^ ($9_1 ^ $14_1);
       HEAP32[global$13 + 4 >> 2] = $3_1;
       $1($3_1, $8_1, ((Math_imul(($14_1 & 255) >>> 7 | 0, 27) ^ $14_1 << 1) & 255 ^ ($11_1 ^ $12_1)) & 255);
       HEAP32[global$13 + 4 >> 2] = $3_1;
       $8_1 = $4_1;
       $4_1 = $9_1 ^ $13_1;
       $1($3_1, $8_1, ((Math_imul(($4_1 & 255) >>> 7 | 0, 27) ^ $4_1 << 1) & 255 ^ ($11_1 ^ $13_1)) & 255);
       HEAP32[global$13 + 4 >> 2] = $3_1;
       $4_1 = $9_1 ^ $10_1;
       $1($3_1, $5_1, ((Math_imul(($4_1 & 255) >>> 7 | 0, 27) ^ $4_1 << 1) & 255 ^ ($9_1 ^ $11_1)) & 255);
       HEAP32[global$13 + 4 >> 2] = $3_1;
       $4_1 = $12_1 ^ $10_1;
       $1($3_1, $7_1, ((Math_imul(($4_1 & 255) >>> 7 | 0, 27) ^ $4_1 << 1) & 255 ^ ($11_1 ^ $10_1)) & 255);
       $1_1 = $1_1 + 1 | 0;
       continue;
      }
      break;
     };
    }
    $1_1 = 0;
    while (1) {
     if (($1_1 | 0) < 4) {
      HEAP32[global$13 + 4 >> 2] = $0_1;
      $4_1 = $5($0_1, $1_1 + ($6_1 << 2) | 0);
      HEAP32[global$13 + 4 >> 2] = $3_1;
      HEAP32[global$13 + 8 >> 2] = $3_1;
      $5_1 = $1_1 << 2;
      $1($3_1, $5_1, $0($3_1, $5_1) ^ $4_1 >>> 24);
      HEAP32[global$13 + 4 >> 2] = $3_1;
      HEAP32[global$13 + 8 >> 2] = $3_1;
      $7_1 = $5_1 + 1 | 0;
      $1($3_1, $7_1, $0($3_1, $7_1) ^ $4_1 >>> 16);
      HEAP32[global$13 + 4 >> 2] = $3_1;
      HEAP32[global$13 + 8 >> 2] = $3_1;
      $7_1 = $5_1 + 2 | 0;
      $1($3_1, $7_1, $0($3_1, $7_1) ^ $4_1 >>> 8);
      HEAP32[global$13 + 4 >> 2] = $3_1;
      HEAP32[global$13 + 8 >> 2] = $3_1;
      $5_1 = $5_1 + 3 | 0;
      $1($3_1, $5_1, $0($3_1, $5_1) ^ $4_1);
      $1_1 = $1_1 + 1 | 0;
      continue;
     }
     break;
    };
    $6_1 = $6_1 + 1 | 0;
    continue;
   }
   break;
  };
  $0_1 = 0;
  while (1) {
   if (($0_1 | 0) < 16) {
    HEAP32[global$13 + 4 >> 2] = $2_1;
    HEAP32[global$13 + 8 >> 2] = $3_1;
    $1($2_1, $0_1, $0($3_1, $0_1));
    $0_1 = $0_1 + 1 | 0;
    continue;
   }
   break;
  };
  global$13 = global$13 + 16 | 0;
 }
 
 function $27($0_1) {
  return $45($0_1, 2, 9);
 }
 
 function $28($0_1) {
  return HEAP32[($0_1 - 20 | 0) + 16 >> 2] >>> 2 | 0;
 }
 
 function $29($0_1, $1_1) {
  var $2_1 = 0, $3_1 = 0;
  if ($1_1 >>> 0 < 256) {
   $1_1 = $1_1 >>> 4 | 0
  } else {
   $1_1 = $30($1_1);
   $3_1 = 31 - Math_clz32($1_1) | 0;
   $2_1 = $3_1 - 7 | 0;
   $1_1 = $1_1 >>> $3_1 - 4 ^ 16;
  }
  $1_1 = HEAP32[(($2_1 << 2) + $0_1 | 0) + 4 >> 2] & -1 << $1_1;
  if ($1_1) {
   $0_1 = HEAP32[((__wasm_ctz_i32($1_1) + ($2_1 << 4) << 2) + $0_1 | 0) + 96 >> 2]
  } else {
   $1_1 = HEAP32[$0_1 >> 2] & -1 << $2_1 + 1;
   if ($1_1) {
    $2_1 = $0_1;
    $0_1 = __wasm_ctz_i32($1_1);
    $0_1 = HEAP32[($2_1 + (__wasm_ctz_i32(HEAP32[($2_1 + ($0_1 << 2) | 0) + 4 >> 2]) + ($0_1 << 4) << 2) | 0) + 96 >> 2];
   } else {
    $0_1 = 0
   }
  }
  return $0_1;
 }
 
 function $30($0_1) {
  return $0_1 >>> 0 < 536870910 ? ((1 << 27 - Math_clz32($0_1)) + $0_1 | 0) - 1 | 0 : $0_1;
 }
 
 function $31() {
  var $0_1 = 0, $1_1 = 0, $2_1 = 0;
  $0_1 = __wasm_memory_size();
  if (($0_1 | 0) <= 0) {
   $0_1 = (__wasm_memory_grow(1 - $0_1 | 0) | 0) < 0
  } else {
   $0_1 = 0
  }
  if ($0_1) {
   wasm2js_trap()
  }
  HEAP32[9260] = 0;
  HEAP32[9652] = 0;
  while (1) {
   if ($1_1 >>> 0 < 23) {
    HEAP32[(($1_1 << 2) + 37040 | 0) + 4 >> 2] = 0;
    $0_1 = 0;
    while (1) {
     if ($0_1 >>> 0 < 16) {
      HEAP32[(($0_1 + ($1_1 << 4) << 2) + 37040 | 0) + 96 >> 2] = 0;
      $0_1 = $0_1 + 1 | 0;
      continue;
     }
     break;
    };
    $1_1 = $1_1 + 1 | 0;
    continue;
   }
   break;
  };
  $0_1 = __wasm_memory_size();
  $2_1 = 16;
  $1_1 = $0_1;
  $32(37040, 38612, $1_1 << $2_1);
  global$10 = 37040;
 }
 
 function $32($0_1, $1_1, $2_1) {
  var $3_1 = 0, $4_1 = 0, $5_1 = 0;
  $1_1 = ($1_1 + 19 & -16) - 4 | 0;
  $4_1 = $2_1 & -16;
  $2_1 = HEAP32[$0_1 + 1568 >> 2];
  if ($2_1) {
   $3_1 = $1_1 - 16 | 0;
   if (($2_1 | 0) == ($3_1 | 0)) {
    $5_1 = HEAP32[$2_1 >> 2];
    $1_1 = $3_1;
   }
  }
  $2_1 = $4_1 - $1_1 | 0;
  if ($2_1 >>> 0 < 20) {
   return
  }
  $2_1 = $2_1 - 8 | 0;
  HEAP32[$1_1 >> 2] = $5_1 & 2 | ($2_1 | 1);
  HEAP32[$1_1 + 4 >> 2] = 0;
  HEAP32[$1_1 + 8 >> 2] = 0;
  $2_1 = $2_1 + ($1_1 + 4 | 0) | 0;
  HEAP32[$2_1 >> 2] = 2;
  HEAP32[$0_1 + 1568 >> 2] = $2_1;
  $21($0_1, $1_1);
 }
 
 function $33() {
  var $0_1 = 0, $1_1 = 0;
  $0_1 = global$0;
  if ($0_1) {
   $8($0_1)
  }
  $0_1 = global$11;
  if ($0_1) {
   $8($0_1)
  }
  $8(2192);
  $8(2400);
  $8(2992);
  $8(3328);
  $8(3664);
  $8(3744);
  $8(3792);
  $8(1440);
  $8(1136);
  $8(1248);
  $1_1 = global$5;
  $0_1 = $10($1_1);
  while (1) {
   if (($0_1 | 0) != ($1_1 | 0)) {
    $12($0_1);
    $24($0_1 + 20 | 0);
    $0_1 = $10($0_1);
    continue;
   }
   break;
  };
 }
 
 function $34($0_1, $1_1) {
  HEAP32[$0_1 + 4 >> 2] = HEAP32[$0_1 + 4 >> 2] & 3 | $1_1;
 }
 
 function $35($0_1, $1_1) {
  HEAP32[$0_1 + 4 >> 2] = $1_1 | HEAP32[$0_1 + 4 >> 2] & -4;
 }
 
 function $36($0_1, $1_1, $2_1) {
  var $3_1 = 0;
  $3_1 = HEAP32[$1_1 + 8 >> 2];
  HEAP32[$0_1 + 4 >> 2] = $1_1 | $2_1;
  HEAP32[$0_1 + 8 >> 2] = $3_1;
  $34($3_1, $0_1);
  HEAP32[$1_1 + 8 >> 2] = $0_1;
 }
 
 function $37($0_1) {
  return (HEAP32[$0_1 >> 2] & -4) + 4 | 0;
 }
 
 function $38($0_1, $1_1) {
  HEAP32[$0_1 >> 2] = $1_1;
  $17($0_1, $1_1, 0);
 }
 
 function $39($0_1) {
  $0_1 = $0_1 << 13 ^ $0_1;
  $0_1 = $0_1 >>> 17 ^ $0_1;
  return $0_1 << 5 ^ $0_1;
 }
 
 function $40($0_1) {
  var $1_1 = 0, $2_1 = 0;
  global$13 = global$13 - 8 | 0;
  $4();
  $2_1 = global$13;
  HEAP32[$2_1 >> 2] = 0;
  HEAP32[$2_1 + 4 >> 2] = 0;
  HEAP32[global$13 >> 2] = $0_1;
  $1_1 = global$13;
  $0_1 = $18($0_1);
  HEAP32[$1_1 + 4 >> 2] = $0_1;
  HEAP32[global$13 >> 2] = $0_1;
  $2_1 = $0($0_1, 0);
  HEAP32[global$13 >> 2] = $0_1;
  $2_1 = $0($0_1, 1) << 8 | $2_1;
  HEAP32[global$13 >> 2] = $0_1;
  $2_1 = $0($0_1, 2) << 16 | $2_1;
  HEAP32[global$13 >> 2] = $0_1;
  $2_1 = $0($0_1, 3) << 24 | $2_1;
  HEAP32[global$13 >> 2] = $0_1;
  $1_1 = $0($0_1, 4);
  HEAP32[global$13 >> 2] = $0_1;
  $1_1 = $0($0_1, 5) << 8 | $1_1;
  HEAP32[global$13 >> 2] = $0_1;
  $1_1 = $0($0_1, 6) << 16 | $1_1;
  HEAP32[global$13 >> 2] = $0_1;
  $2_1 = ($0($0_1, 7) << 24 | $1_1) ^ $2_1;
  HEAP32[global$13 >> 2] = $0_1;
  $1_1 = $0($0_1, 8);
  HEAP32[global$13 >> 2] = $0_1;
  $1_1 = $0($0_1, 9) << 8 | $1_1;
  HEAP32[global$13 >> 2] = $0_1;
  $1_1 = $0($0_1, 10) << 16 | $1_1;
  HEAP32[global$13 >> 2] = $0_1;
  $2_1 = ($0($0_1, 11) << 24 | $1_1) ^ $2_1;
  HEAP32[global$13 >> 2] = $0_1;
  $1_1 = $0($0_1, 12);
  HEAP32[global$13 >> 2] = $0_1;
  $1_1 = $0($0_1, 13) << 8 | $1_1;
  HEAP32[global$13 >> 2] = $0_1;
  $1_1 = $0($0_1, 14) << 16 | $1_1;
  HEAP32[global$13 >> 2] = $0_1;
  $0_1 = ($0($0_1, 15) << 24 | $1_1) ^ $2_1;
  if (!$0_1) {
   $0_1 = -1640531527
  }
  global$13 = global$13 + 8 | 0;
  return $0_1;
 }
 
 function $41($0_1) {
  var $1_1 = 0;
  global$13 = global$13 - 8 | 0;
  $4();
  $1_1 = global$13;
  HEAP32[$1_1 >> 2] = 0;
  HEAP32[$1_1 + 4 >> 2] = 0;
  $1_1 = 15;
  while (1) {
   if (($1_1 | 0) >= 12) {
    block : {
     HEAP32[global$13 >> 2] = $0_1;
     HEAP32[global$13 + 4 >> 2] = $0_1;
     $1($0_1, $1_1, $0($0_1, $1_1) + 1 & 255);
     HEAP32[global$13 >> 2] = $0_1;
     if ($0($0_1, $1_1)) {
      break block
     }
     $1_1 = $1_1 - 1 | 0;
     continue;
    }
   }
   break;
  };
  global$13 = global$13 + 8 | 0;
 }
 
 function $42($0_1, $1_1) {
  var $2_1 = 0, $3_1 = 0, $4_1 = 0, $5_1 = 0, $6_1 = 0, $7_1 = 0, $8_1 = 0, $9_1 = 0;
  global$13 = global$13 - 36 | 0;
  $4();
  wasm2js_memory_fill(global$13, 0, 36);
  HEAP32[global$13 >> 2] = $0_1;
  HEAP32[global$13 + 4 >> 2] = $0_1;
  if (($2($0_1) | 0) > 64) {
   HEAP32[global$13 + 4 >> 2] = $0_1;
   $4_1 = global$13;
   $0_1 = $18($0_1);
   HEAP32[$4_1 >> 2] = $0_1;
  }
  $4_1 = global$13;
  $5_1 = $3(64);
  HEAP32[$4_1 + 8 >> 2] = $5_1;
  while (1) {
   HEAP32[global$13 + 4 >> 2] = $0_1;
   if (($2($0_1) | 0) > ($2_1 | 0)) {
    HEAP32[global$13 + 4 >> 2] = $5_1;
    HEAP32[global$13 + 12 >> 2] = $0_1;
    $1($5_1, $2_1, $0($0_1, $2_1));
    $2_1 = $2_1 + 1 | 0;
    continue;
   }
   break;
  };
  $4_1 = global$13;
  $0_1 = $3(64);
  HEAP32[$4_1 + 16 >> 2] = $0_1;
  $4_1 = global$13;
  $2_1 = $3(64);
  HEAP32[$4_1 + 20 >> 2] = $2_1;
  while (1) {
   if (($3_1 | 0) < 64) {
    HEAP32[global$13 + 4 >> 2] = $0_1;
    HEAP32[global$13 + 12 >> 2] = $5_1;
    $1($0_1, $3_1, ($0($5_1, $3_1) ^ 92) & 255);
    HEAP32[global$13 + 4 >> 2] = $2_1;
    HEAP32[global$13 + 12 >> 2] = $5_1;
    $1($2_1, $3_1, ($0($5_1, $3_1) ^ 54) & 255);
    $3_1 = $3_1 + 1 | 0;
    continue;
   }
   break;
  };
  HEAP32[global$13 + 4 >> 2] = $2_1;
  $3_1 = global$13;
  $5_1 = $2($2_1);
  HEAP32[global$13 + 4 >> 2] = $1_1;
  $4_1 = $3_1;
  $3_1 = $3($2($1_1) + $5_1 | 0);
  HEAP32[$4_1 + 24 >> 2] = $3_1;
  while (1) {
   HEAP32[global$13 + 4 >> 2] = $2_1;
   if (($2($2_1) | 0) > ($6_1 | 0)) {
    HEAP32[global$13 + 4 >> 2] = $3_1;
    HEAP32[global$13 + 12 >> 2] = $2_1;
    $1($3_1, $6_1, $0($2_1, $6_1));
    $6_1 = $6_1 + 1 | 0;
    continue;
   }
   break;
  };
  while (1) {
   HEAP32[global$13 + 4 >> 2] = $1_1;
   if (($2($1_1) | 0) > ($7_1 | 0)) {
    HEAP32[global$13 + 4 >> 2] = $3_1;
    HEAP32[global$13 + 12 >> 2] = $2_1;
    $6_1 = $2($2_1) + $7_1 | 0;
    HEAP32[global$13 + 12 >> 2] = $1_1;
    $1($3_1, $6_1, $0($1_1, $7_1));
    $7_1 = $7_1 + 1 | 0;
    continue;
   }
   break;
  };
  HEAP32[global$13 + 4 >> 2] = $3_1;
  $4_1 = global$13;
  $1_1 = $18($3_1);
  HEAP32[$4_1 + 28 >> 2] = $1_1;
  HEAP32[global$13 + 4 >> 2] = $0_1;
  $2_1 = global$13;
  $3_1 = $2($0_1);
  HEAP32[global$13 + 4 >> 2] = $1_1;
  $4_1 = $2_1;
  $2_1 = $3($2($1_1) + $3_1 | 0);
  HEAP32[$4_1 + 32 >> 2] = $2_1;
  while (1) {
   HEAP32[global$13 + 4 >> 2] = $0_1;
   if (($2($0_1) | 0) > ($8_1 | 0)) {
    HEAP32[global$13 + 4 >> 2] = $2_1;
    HEAP32[global$13 + 12 >> 2] = $0_1;
    $1($2_1, $8_1, $0($0_1, $8_1));
    $8_1 = $8_1 + 1 | 0;
    continue;
   }
   break;
  };
  while (1) {
   HEAP32[global$13 + 4 >> 2] = $1_1;
   if (($2($1_1) | 0) > ($9_1 | 0)) {
    HEAP32[global$13 + 4 >> 2] = $2_1;
    HEAP32[global$13 + 12 >> 2] = $0_1;
    $3_1 = $2($0_1) + $9_1 | 0;
    HEAP32[global$13 + 12 >> 2] = $1_1;
    $1($2_1, $3_1, $0($1_1, $9_1));
    $9_1 = $9_1 + 1 | 0;
    continue;
   }
   break;
  };
  HEAP32[global$13 + 4 >> 2] = $2_1;
  $0_1 = $18($2_1);
  global$13 = global$13 + 36 | 0;
  return $0_1;
 }
 
 function $43($0_1, $1_1, $2_1, $3_1) {
  var $4_1 = 0, $5_1 = 0, $6_1 = 0, $7_1 = 0;
  global$13 = global$13 - 8 | 0;
  $4();
  $4_1 = global$13;
  HEAP32[$4_1 >> 2] = 0;
  HEAP32[$4_1 + 4 >> 2] = 0;
  while (1) {
   if (($3_1 | 0) > ($5_1 | 0)) {
    $4_1 = $3_1 - $5_1 | 0;
    $6_1 = ($4_1 | 0) >= 16 ? 16 : $4_1;
    $4_1 = 0;
    while (1) {
     if (($4_1 | 0) < ($6_1 | 0)) {
      HEAP32[global$13 >> 2] = $0_1;
      HEAP32[global$13 + 4 >> 2] = $0_1;
      $7_1 = $0($0_1, $4_1);
      HEAP32[global$13 + 4 >> 2] = $2_1;
      $1($0_1, $4_1, $0($2_1, $4_1 + $5_1 | 0) ^ $7_1);
      $4_1 = $4_1 + 1 | 0;
      continue;
     }
     break;
    };
    HEAP32[global$13 >> 2] = $0_1;
    HEAP32[global$13 + 4 >> 2] = $1_1;
    $44($0_1, $1_1);
    $5_1 = $5_1 + 16 | 0;
    continue;
   }
   break;
  };
  global$13 = global$13 + 8 | 0;
 }
 
 function $44($0_1, $1_1) {
  var $2_1 = 0, $3_1 = 0, $4_1 = 0, $5_1 = 0, $6_1 = 0, $7_1 = 0, $8_1 = 0;
  global$13 = global$13 - 16 | 0;
  $4();
  $4_1 = global$13;
  HEAP32[$4_1 >> 2] = 0;
  HEAP32[$4_1 + 4 >> 2] = 0;
  $4_1 = global$13;
  HEAP32[$4_1 + 8 >> 2] = 0;
  HEAP32[$4_1 + 12 >> 2] = 0;
  $4_1 = global$13;
  $5_1 = $3(16);
  HEAP32[$4_1 >> 2] = $5_1;
  $4_1 = global$13;
  $2_1 = $3(16);
  HEAP32[$4_1 + 4 >> 2] = $2_1;
  while (1) {
   if (($3_1 | 0) < 16) {
    HEAP32[global$13 + 8 >> 2] = $2_1;
    HEAP32[global$13 + 12 >> 2] = $0_1;
    $1($2_1, $3_1, $0($0_1, $3_1));
    $3_1 = $3_1 + 1 | 0;
    continue;
   }
   break;
  };
  while (1) {
   if (($7_1 | 0) < 128) {
    HEAP32[global$13 + 8 >> 2] = $1_1;
    if ($0($1_1, $7_1 >>> 3 | 0) >>> (7 - ($7_1 & 7) & 7) & 1) {
     $3_1 = 0;
     while (1) {
      if (($3_1 | 0) < 16) {
       HEAP32[global$13 + 8 >> 2] = $5_1;
       HEAP32[global$13 + 12 >> 2] = $5_1;
       $4_1 = $0($5_1, $3_1);
       HEAP32[global$13 + 12 >> 2] = $2_1;
       $1($5_1, $3_1, $0($2_1, $3_1) ^ $4_1);
       $3_1 = $3_1 + 1 | 0;
       continue;
      }
      break;
     };
    }
    $3_1 = 0;
    $6_1 = 0;
    while (1) {
     if (($6_1 | 0) < 16) {
      HEAP32[global$13 + 8 >> 2] = $2_1;
      $4_1 = $0($2_1, $6_1) & 1;
      HEAP32[global$13 + 8 >> 2] = $2_1;
      HEAP32[global$13 + 12 >> 2] = $2_1;
      $1($2_1, $6_1, ($3_1 << 7 | $0($2_1, $6_1) >>> 1) & 255);
      $3_1 = $4_1;
      $6_1 = $6_1 + 1 | 0;
      continue;
     }
     break;
    };
    if ($3_1) {
     HEAP32[global$13 + 8 >> 2] = $2_1;
     HEAP32[global$13 + 12 >> 2] = $2_1;
     $1($2_1, 0, $0($2_1, 0) ^ 225);
    }
    $7_1 = $7_1 + 1 | 0;
    continue;
   }
   break;
  };
  while (1) {
   if (($8_1 | 0) < 16) {
    HEAP32[global$13 + 8 >> 2] = $0_1;
    HEAP32[global$13 + 12 >> 2] = $5_1;
    $1($0_1, $8_1, $0($5_1, $8_1));
    $8_1 = $8_1 + 1 | 0;
    continue;
   }
   break;
  };
  global$13 = global$13 + 16 | 0;
 }
 
 function $45($0_1, $1_1, $2_1) {
  var $3_1 = 0, $4_1 = 0;
  global$13 = global$13 - 8 | 0;
  $4();
  $3_1 = global$13;
  HEAP32[$3_1 >> 2] = 0;
  HEAP32[$3_1 + 4 >> 2] = 0;
  $3_1 = global$13;
  $2_1 = $11(12, $2_1);
  HEAP32[$3_1 >> 2] = $2_1;
  HEAP32[global$13 + 4 >> 2] = $2_1;
  $4_1 = global$13;
  global$13 = global$13 - 16 | 0;
  $4();
  $3_1 = global$13;
  HEAP32[$3_1 >> 2] = 0;
  HEAP32[$3_1 + 4 >> 2] = 0;
  $3_1 = global$13;
  HEAP32[$3_1 + 8 >> 2] = 0;
  HEAP32[$3_1 + 12 >> 2] = 0;
  if (!$2_1) {
   $3_1 = global$13;
   $2_1 = $11(12, 3);
   HEAP32[$3_1 >> 2] = $2_1;
  }
  HEAP32[global$13 + 4 >> 2] = $2_1;
  $38($2_1, 0);
  HEAP32[global$13 + 4 >> 2] = $2_1;
  HEAP32[$2_1 + 4 >> 2] = 0;
  HEAP32[global$13 + 4 >> 2] = $2_1;
  HEAP32[$2_1 + 8 >> 2] = 0;
  if (1073741820 >>> $1_1 >>> 0 < $0_1 >>> 0) {
   fimport$0(1136, 1184, 19, 57);
   wasm2js_trap();
  }
  $3_1 = global$13;
  $0_1 = $0_1 << $1_1;
  $1_1 = $11($0_1, 1);
  HEAP32[$3_1 + 8 >> 2] = $1_1;
  HEAP32[global$13 + 4 >> 2] = $2_1;
  HEAP32[global$13 + 12 >> 2] = $1_1;
  $38($2_1, $1_1);
  HEAP32[global$13 + 4 >> 2] = $2_1;
  HEAP32[$2_1 + 4 >> 2] = $1_1;
  HEAP32[global$13 + 4 >> 2] = $2_1;
  HEAP32[$2_1 + 8 >> 2] = $0_1;
  global$13 = global$13 + 16 | 0;
  HEAP32[$4_1 >> 2] = $2_1;
  global$13 = global$13 + 8 | 0;
  return $2_1;
 }
 
 function $46() {
  global$2 = (__wasm_memory_size() << 16) - 37040 >>> 1 | 0;
  global$5 = $22(1360);
  global$7 = $22(1392);
  global$9 = $22(1536);
  global$11 = $3(0);
 }
 
 function $53($0_1, $1_1, $2_1, $3_1, $4_1, $5_1, $6_1, $7_1, $8_1) {
  $0_1 = $0_1 | 0;
  $1_1 = $1_1 | 0;
  $2_1 = $2_1 | 0;
  $3_1 = $3_1 | 0;
  $4_1 = $4_1 | 0;
  $5_1 = $5_1 | 0;
  $6_1 = $6_1 | 0;
  $7_1 = $7_1 | 0;
  $8_1 = $8_1 | 0;
  var $9_1 = 0, $10_1 = 0, $11_1 = 0, $12_1 = 0, $13_1 = 0, $14_1 = 0, wasm2js_i32$0 = 0, wasm2js_i32$1 = 0;
  global$13 = global$13 - 108 | 0;
  $4();
  wasm2js_memory_fill(global$13, 0, 108);
  block : {
   if (!global$12 | ($1_1 | 0) != 4 | (($5_1 | 0) != 16 | ($7_1 | 0) != 16) | ($3_1 | 0) < 120) {
    break block
   }
   $9_1 = global$13;
   $10_1 = $7($0_1, $1_1);
   HEAP32[$9_1 >> 2] = $10_1;
   $0_1 = global$13;
   $9_1 = $7($2_1, $3_1);
   HEAP32[$0_1 + 4 >> 2] = $9_1;
   $0_1 = global$13;
   $4_1 = $7($4_1, $5_1);
   HEAP32[$0_1 + 8 >> 2] = $4_1;
   $0_1 = global$13;
   $7_1 = $7($6_1, $7_1);
   HEAP32[$0_1 + 12 >> 2] = $7_1;
   $0_1 = global$11;
   HEAP32[global$13 + 16 >> 2] = $0_1;
   $1_1 = global$13;
   $5_1 = $3($2($0_1) + 29 | 0);
   HEAP32[$1_1 + 20 >> 2] = $5_1;
   $0_1 = 0;
   $2_1 = 0;
   while (1) {
    if (($2_1 | 0) < 21) {
     HEAP32[global$13 + 16 >> 2] = $5_1;
     $1_1 = $0_1;
     $0_1 = $0_1 + 1 | 0;
     $1($5_1, $1_1, $15(3792, $2_1) & 255);
     $2_1 = $2_1 + 1 | 0;
     continue;
    }
    break;
   };
   $2_1 = 0;
   while (1) {
    $1_1 = global$11;
    HEAP32[global$13 + 16 >> 2] = $1_1;
    if (($2($1_1) | 0) > ($2_1 | 0)) {
     HEAP32[global$13 + 16 >> 2] = $5_1;
     $1_1 = $0_1;
     $0_1 = $0_1 + 1 | 0;
     $6_1 = global$11;
     HEAP32[global$13 + 24 >> 2] = $6_1;
     $1($5_1, $1_1, $0($6_1, $2_1));
     $2_1 = $2_1 + 1 | 0;
     continue;
    }
    break;
   };
   $2_1 = 0;
   while (1) {
    if (($2_1 | 0) < 4) {
     HEAP32[global$13 + 16 >> 2] = $5_1;
     $1_1 = $0_1;
     $0_1 = $0_1 + 1 | 0;
     HEAP32[global$13 + 24 >> 2] = $10_1;
     $1($5_1, $1_1, $0($10_1, $2_1));
     $2_1 = $2_1 + 1 | 0;
     continue;
    }
    break;
   };
   HEAP32[global$13 + 16 >> 2] = $5_1;
   $1($5_1, $0_1, $3_1 >>> 24 | 0);
   HEAP32[global$13 + 16 >> 2] = $5_1;
   $0_1 = $0_1 + 1 | 0;
   $1_1 = $0_1 + 1 | 0;
   $1($5_1, $0_1, $3_1 >>> 16 & 255);
   HEAP32[global$13 + 16 >> 2] = $5_1;
   $1($5_1, $1_1, $3_1 >>> 8 & 255);
   HEAP32[global$13 + 16 >> 2] = $5_1;
   $1($5_1, $1_1 + 1 | 0, $3_1 & 255);
   $0_1 = global$13;
   $1_1 = $27($3_1);
   HEAP32[$0_1 + 28 >> 2] = $1_1;
   $0_1 = 0;
   while (1) {
    if (($0_1 | 0) < ($3_1 | 0)) {
     HEAP32[global$13 + 16 >> 2] = $1_1;
     $13($1_1, $0_1, $0_1);
     $0_1 = $0_1 + 1 | 0;
     continue;
    }
    break;
   };
   HEAP32[global$13 + 16 >> 2] = $5_1;
   $2_1 = $40($5_1);
   $5_1 = $3_1 - 1 | 0;
   while (1) {
    if (($5_1 | 0) > 0) {
     $2_1 = $39($2_1);
     $0_1 = ($2_1 >>> 0) % ($5_1 + 1 >>> 0) | 0;
     HEAP32[global$13 + 16 >> 2] = $1_1;
     $6_1 = $14($1_1, $5_1);
     HEAP32[global$13 + 16 >> 2] = $1_1;
     HEAP32[global$13 + 24 >> 2] = $1_1;
     $13($1_1, $5_1, $14($1_1, $0_1));
     HEAP32[global$13 + 16 >> 2] = $1_1;
     $13($1_1, $0_1, $6_1);
     $5_1 = $5_1 - 1 | 0;
     continue;
    }
    break;
   };
   $0_1 = global$13;
   $2_1 = $3($3_1);
   HEAP32[$0_1 + 32 >> 2] = $2_1;
   $0_1 = 0;
   while (1) {
    if (($0_1 | 0) < ($3_1 | 0)) {
     HEAP32[global$13 + 16 >> 2] = $2_1;
     HEAP32[global$13 + 24 >> 2] = $1_1;
     $5_1 = $14($1_1, $0_1);
     HEAP32[global$13 + 24 >> 2] = $9_1;
     $1($2_1, $5_1, $0($9_1, $0_1));
     $0_1 = $0_1 + 1 | 0;
     continue;
    }
    break;
   };
   HEAP32[global$13 + 16 >> 2] = $2_1;
   if (($0($2_1, 0) | 0) != 86) {
    $0_1 = 1
   } else {
    HEAP32[global$13 + 16 >> 2] = $2_1;
    $0_1 = ($0($2_1, 1) | 0) != 68;
   }
   if ($0_1) {
    $0_1 = 1
   } else {
    HEAP32[global$13 + 16 >> 2] = $2_1;
    $0_1 = ($0($2_1, 2) | 0) != 49;
   }
   if ($0_1) {
    break block
   }
   HEAP32[global$13 + 16 >> 2] = $2_1;
   if (($0($2_1, 3) | 0) != 1) {
    break block
   }
   $0_1 = global$13;
   $10_1 = $3(16);
   HEAP32[$0_1 + 36 >> 2] = $10_1;
   $0_1 = 0;
   while (1) {
    if (($0_1 | 0) < 16) {
     HEAP32[global$13 + 16 >> 2] = $10_1;
     HEAP32[global$13 + 24 >> 2] = $2_1;
     $1($10_1, $0_1, $0($2_1, $0_1 + 4 | 0));
     $0_1 = $0_1 + 1 | 0;
     continue;
    }
    break;
   };
   $0_1 = global$13;
   $9_1 = $3(8);
   HEAP32[$0_1 + 40 >> 2] = $9_1;
   $0_1 = 0;
   while (1) {
    if (($0_1 | 0) < 8) {
     HEAP32[global$13 + 16 >> 2] = $9_1;
     HEAP32[global$13 + 24 >> 2] = $2_1;
     $1($9_1, $0_1, $0($2_1, $0_1 + 20 | 0));
     $0_1 = $0_1 + 1 | 0;
     continue;
    }
    break;
   };
   $0_1 = global$13;
   $11_1 = $3(12);
   HEAP32[$0_1 + 44 >> 2] = $11_1;
   $0_1 = 0;
   while (1) {
    if (($0_1 | 0) < 12) {
     HEAP32[global$13 + 16 >> 2] = $11_1;
     HEAP32[global$13 + 24 >> 2] = $2_1;
     $1($11_1, $0_1, $0($2_1, $0_1 + 28 | 0));
     $0_1 = $0_1 + 1 | 0;
     continue;
    }
    break;
   };
   $0_1 = global$13;
   $5_1 = $3(32);
   HEAP32[$0_1 + 48 >> 2] = $5_1;
   $0_1 = 0;
   while (1) {
    if (($0_1 | 0) < 32) {
     HEAP32[global$13 + 16 >> 2] = $5_1;
     HEAP32[global$13 + 24 >> 2] = $2_1;
     $1($5_1, $0_1, $0($2_1, $0_1 + 40 | 0));
     $0_1 = $0_1 + 1 | 0;
     continue;
    }
    break;
   };
   $0_1 = global$13;
   $6_1 = $3(16);
   HEAP32[$0_1 + 52 >> 2] = $6_1;
   $0_1 = 0;
   while (1) {
    if (($0_1 | 0) < 16) {
     HEAP32[global$13 + 16 >> 2] = $6_1;
     HEAP32[global$13 + 24 >> 2] = $2_1;
     $1($6_1, $0_1, $0($2_1, $0_1 + 72 | 0));
     $0_1 = $0_1 + 1 | 0;
     continue;
    }
    break;
   };
   $0_1 = global$13;
   $12_1 = $3(12);
   HEAP32[$0_1 + 56 >> 2] = $12_1;
   $0_1 = 0;
   while (1) {
    if (($0_1 | 0) < 12) {
     HEAP32[global$13 + 16 >> 2] = $12_1;
     HEAP32[global$13 + 24 >> 2] = $2_1;
     $1($12_1, $0_1, $0($2_1, $0_1 + 88 | 0));
     $0_1 = $0_1 + 1 | 0;
     continue;
    }
    break;
   };
   $0_1 = global$13;
   $13_1 = $3(16);
   HEAP32[$0_1 + 60 >> 2] = $13_1;
   $0_1 = 0;
   while (1) {
    if (($0_1 | 0) < 16) {
     HEAP32[global$13 + 16 >> 2] = $13_1;
     HEAP32[global$13 + 24 >> 2] = $2_1;
     $1($13_1, $0_1, $0($2_1, $0_1 + 100 | 0));
     $0_1 = $0_1 + 1 | 0;
     continue;
    }
    break;
   };
   HEAP32[global$13 + 16 >> 2] = $2_1;
   $0_1 = $0($2_1, 116) << 24;
   HEAP32[global$13 + 16 >> 2] = $2_1;
   $0_1 = $0($2_1, 117) << 16 | $0_1;
   HEAP32[global$13 + 16 >> 2] = $2_1;
   $0_1 = $0($2_1, 118) << 8 | $0_1;
   HEAP32[global$13 + 16 >> 2] = $2_1;
   $0_1 = $0($2_1, 119) | $0_1;
   if (($3_1 | 0) < ($0_1 + 120 | 0) | ($0_1 | 0) < 0) {
    break block
   }
   $1_1 = global$13;
   $14_1 = $3($0_1);
   HEAP32[$1_1 + 64 >> 2] = $14_1;
   $1_1 = 0;
   while (1) {
    if (($0_1 | 0) > ($1_1 | 0)) {
     HEAP32[global$13 + 16 >> 2] = $14_1;
     HEAP32[global$13 + 24 >> 2] = $2_1;
     $1($14_1, $1_1, $0($2_1, $1_1 + 120 | 0));
     $1_1 = $1_1 + 1 | 0;
     continue;
    }
    break;
   };
   $0_1 = global$13;
   $3_1 = $3(40);
   HEAP32[$0_1 + 68 >> 2] = $3_1;
   $0_1 = 0;
   $2_1 = 0;
   while (1) {
    if (($2_1 | 0) < 16) {
     HEAP32[global$13 + 16 >> 2] = $3_1;
     $1_1 = $0_1;
     $0_1 = $0_1 + 1 | 0;
     HEAP32[global$13 + 24 >> 2] = $4_1;
     $1($3_1, $1_1, $0($4_1, $2_1));
     $2_1 = $2_1 + 1 | 0;
     continue;
    }
    break;
   };
   $2_1 = 0;
   while (1) {
    if (($2_1 | 0) < 16) {
     HEAP32[global$13 + 16 >> 2] = $3_1;
     $1_1 = $0_1;
     $0_1 = $0_1 + 1 | 0;
     HEAP32[global$13 + 24 >> 2] = $10_1;
     $1($3_1, $1_1, $0($10_1, $2_1));
     $2_1 = $2_1 + 1 | 0;
     continue;
    }
    break;
   };
   $2_1 = 0;
   while (1) {
    if (($2_1 | 0) < 8) {
     HEAP32[global$13 + 16 >> 2] = $3_1;
     $1_1 = $0_1;
     $0_1 = $0_1 + 1 | 0;
     HEAP32[global$13 + 24 >> 2] = $9_1;
     $1($3_1, $1_1, $0($9_1, $2_1));
     $2_1 = $2_1 + 1 | 0;
     continue;
    }
    break;
   };
   $0_1 = global$13;
   $1_1 = $3(14);
   HEAP32[$0_1 + 72 >> 2] = $1_1;
   $0_1 = 0;
   while (1) {
    if (($0_1 | 0) < 14) {
     HEAP32[global$13 + 16 >> 2] = $1_1;
     $1($1_1, $0_1, $15(4192, $0_1) & 255);
     $0_1 = $0_1 + 1 | 0;
     continue;
    }
    break;
   };
   $0_1 = global$11;
   HEAP32[global$13 + 16 >> 2] = $0_1;
   HEAP32[global$13 + 24 >> 2] = $3_1;
   HEAP32[global$13 + 76 >> 2] = $1_1;
   $2_1 = global$13;
   $1_1 = $25($0_1, $3_1, $1_1);
   HEAP32[$2_1 + 80 >> 2] = $1_1;
   HEAP32[global$13 + 16 >> 2] = $1_1;
   HEAP32[global$13 + 24 >> 2] = $11_1;
   HEAP32[global$13 + 76 >> 2] = $5_1;
   HEAP32[global$13 + 84 >> 2] = $6_1;
   HEAP32[global$13 + 88 >> 2] = $7_1;
   $0_1 = global$13;
   $3_1 = $16($1_1, $11_1, $5_1, $6_1, $7_1);
   HEAP32[$0_1 + 92 >> 2] = $3_1;
   $0_1 = 0;
   while (1) {
    HEAP32[global$13 + 16 >> 2] = $1_1;
    if (($2($1_1) | 0) > ($0_1 | 0)) {
     HEAP32[global$13 + 16 >> 2] = $1_1;
     $1($1_1, $0_1, 0);
     $0_1 = $0_1 + 1 | 0;
     continue;
    }
    break;
   };
   if (!$3_1) {
    break block
   }
   HEAP32[global$13 + 16 >> 2] = $3_1;
   HEAP32[global$13 + 24 >> 2] = $12_1;
   HEAP32[global$13 + 76 >> 2] = $14_1;
   HEAP32[global$13 + 84 >> 2] = $13_1;
   HEAP32[global$13 + 88 >> 2] = $7_1;
   $1_1 = global$13;
   $0_1 = $16($3_1, $12_1, $14_1, $13_1, $7_1);
   HEAP32[$1_1 + 96 >> 2] = $0_1;
   HEAP32[global$13 + 100 >> 2] = $3_1;
   $2_1 = 0;
   while (1) {
    HEAP32[global$13 + 16 >> 2] = $3_1;
    if (($2($3_1) | 0) > ($2_1 | 0)) {
     HEAP32[global$13 + 16 >> 2] = $3_1;
     $1($3_1, $2_1, 0);
     $2_1 = $2_1 + 1 | 0;
     continue;
    }
    break;
   };
   if (!$0_1) {
    break block
   }
   HEAP32[global$13 + 104 >> 2] = $0_1;
   $1_1 = 0;
   while (1) {
    HEAP32[global$13 + 16 >> 2] = $0_1;
    if (($2($0_1) | 0) > ($1_1 | 0)) {
     HEAP32[global$13 + 16 >> 2] = $0_1;
     (wasm2js_i32$0 = $1_1 + $8_1 | 0, wasm2js_i32$1 = $0($0_1, $1_1)), HEAP8[wasm2js_i32$0 | 0] = wasm2js_i32$1;
     $1_1 = $1_1 + 1 | 0;
     continue;
    }
    break;
   };
   HEAP32[global$13 + 16 >> 2] = $0_1;
   $0_1 = $2($0_1);
   global$13 = global$13 + 108 | 0;
   return $0_1 | 0;
  }
  global$13 = global$13 + 108 | 0;
  return -1;
 }
 
 function $54($0_1, $1_1, $2_1, $3_1, $4_1, $5_1, $6_1, $7_1, $8_1, $9_1, $10_1, $11_1, $12_1, $13_1, $14_1, $15_1, $16_1, $17_1, $18_1, $19_1, $20_1) {
  $0_1 = $0_1 | 0;
  $1_1 = $1_1 | 0;
  $2_1 = $2_1 | 0;
  $3_1 = $3_1 | 0;
  $4_1 = $4_1 | 0;
  $5_1 = $5_1 | 0;
  $6_1 = $6_1 | 0;
  $7_1 = $7_1 | 0;
  $8_1 = $8_1 | 0;
  $9_1 = $9_1 | 0;
  $10_1 = $10_1 | 0;
  $11_1 = $11_1 | 0;
  $12_1 = $12_1 | 0;
  $13_1 = $13_1 | 0;
  $14_1 = $14_1 | 0;
  $15_1 = $15_1 | 0;
  $16_1 = $16_1 | 0;
  $17_1 = $17_1 | 0;
  $18_1 = $18_1 | 0;
  $19_1 = $19_1 | 0;
  $20_1 = $20_1 | 0;
  var $21_1 = 0, $22_1 = 0, $23_1 = 0, $24_1 = 0, $25_1 = 0, $26_1 = 0, $27_1 = 0, $28_1 = 0, $29_1 = 0, wasm2js_i32$0 = 0, wasm2js_i32$1 = 0;
  global$13 = global$13 - 88 | 0;
  $4();
  wasm2js_memory_fill(global$13, 0, 88);
  block1 : {
   block : {
    if (!global$12) {
     break block
    }
    $29_1 = global$13;
    $1_1 = $7($0_1, $1_1);
    HEAP32[$29_1 >> 2] = $1_1;
    $0_1 = global$13;
    $2_1 = $7($2_1, $3_1);
    HEAP32[$0_1 + 4 >> 2] = $2_1;
    $0_1 = global$13;
    $3_1 = $7($4_1, $5_1);
    HEAP32[$0_1 + 8 >> 2] = $3_1;
    $0_1 = global$13;
    $4_1 = $7($6_1, $7_1);
    HEAP32[$0_1 + 12 >> 2] = $4_1;
    $0_1 = global$13;
    $5_1 = $7($8_1, $9_1);
    HEAP32[$0_1 + 16 >> 2] = $5_1;
    $0_1 = global$13;
    $6_1 = $7($10_1, $11_1);
    HEAP32[$0_1 + 20 >> 2] = $6_1;
    $0_1 = global$13;
    $7_1 = $7($12_1, $13_1);
    HEAP32[$0_1 + 24 >> 2] = $7_1;
    $0_1 = global$13;
    $8_1 = $7($14_1, $15_1);
    HEAP32[$0_1 + 28 >> 2] = $8_1;
    $0_1 = global$13;
    $9_1 = $7($16_1, $17_1);
    HEAP32[$0_1 + 32 >> 2] = $9_1;
    $0_1 = global$13;
    $10_1 = $7($18_1, $19_1);
    HEAP32[$0_1 + 36 >> 2] = $10_1;
    HEAP32[global$13 + 40 >> 2] = $1_1;
    $0_1 = global$13;
    $11_1 = $2($1_1);
    HEAP32[global$13 + 40 >> 2] = $2_1;
    $11_1 = $2($2_1) + $11_1 | 0;
    HEAP32[global$13 + 40 >> 2] = $3_1;
    $11_1 = $3($2($3_1) + $11_1 | 0);
    HEAP32[$0_1 + 44 >> 2] = $11_1;
    while (1) {
     HEAP32[global$13 + 40 >> 2] = $1_1;
     if (($2($1_1) | 0) > ($24_1 | 0)) {
      HEAP32[global$13 + 40 >> 2] = $11_1;
      $0_1 = $21_1;
      $21_1 = $0_1 + 1 | 0;
      HEAP32[global$13 + 48 >> 2] = $1_1;
      $1($11_1, $0_1, $0($1_1, $24_1));
      $24_1 = $24_1 + 1 | 0;
      continue;
     }
     break;
    };
    while (1) {
     HEAP32[global$13 + 40 >> 2] = $2_1;
     if (($2($2_1) | 0) > ($25_1 | 0)) {
      HEAP32[global$13 + 40 >> 2] = $11_1;
      $0_1 = $21_1;
      $21_1 = $0_1 + 1 | 0;
      HEAP32[global$13 + 48 >> 2] = $2_1;
      $1($11_1, $0_1, $0($2_1, $25_1));
      $25_1 = $25_1 + 1 | 0;
      continue;
     }
     break;
    };
    while (1) {
     HEAP32[global$13 + 40 >> 2] = $3_1;
     if (($2($3_1) | 0) > ($26_1 | 0)) {
      HEAP32[global$13 + 40 >> 2] = $11_1;
      $0_1 = $21_1;
      $21_1 = $0_1 + 1 | 0;
      HEAP32[global$13 + 48 >> 2] = $3_1;
      $1($11_1, $0_1, $0($3_1, $26_1));
      $26_1 = $26_1 + 1 | 0;
      continue;
     }
     break;
    };
    $1_1 = global$13;
    $0_1 = $3(14);
    HEAP32[$1_1 + 52 >> 2] = $0_1;
    while (1) {
     if (($22_1 | 0) < 14) {
      HEAP32[global$13 + 40 >> 2] = $0_1;
      $1($0_1, $22_1, $15(4192, $22_1) & 255);
      $22_1 = $22_1 + 1 | 0;
      continue;
     }
     break;
    };
    $1_1 = global$11;
    HEAP32[global$13 + 40 >> 2] = $1_1;
    HEAP32[global$13 + 48 >> 2] = $11_1;
    HEAP32[global$13 + 56 >> 2] = $0_1;
    $2_1 = global$13;
    $0_1 = $25($1_1, $11_1, $0_1);
    HEAP32[$2_1 + 60 >> 2] = $0_1;
    HEAP32[global$13 + 40 >> 2] = $0_1;
    HEAP32[global$13 + 48 >> 2] = $5_1;
    HEAP32[global$13 + 56 >> 2] = $6_1;
    HEAP32[global$13 + 64 >> 2] = $7_1;
    HEAP32[global$13 + 68 >> 2] = $4_1;
    $2_1 = global$13;
    $1_1 = $16($0_1, $5_1, $6_1, $7_1, $4_1);
    HEAP32[$2_1 + 72 >> 2] = $1_1;
    while (1) {
     HEAP32[global$13 + 40 >> 2] = $0_1;
     if (($2($0_1) | 0) > ($27_1 | 0)) {
      HEAP32[global$13 + 40 >> 2] = $0_1;
      $1($0_1, $27_1, 0);
      $27_1 = $27_1 + 1 | 0;
      continue;
     }
     break;
    };
    if (!$1_1) {
     break block
    }
    HEAP32[global$13 + 40 >> 2] = $1_1;
    HEAP32[global$13 + 48 >> 2] = $8_1;
    HEAP32[global$13 + 56 >> 2] = $9_1;
    HEAP32[global$13 + 64 >> 2] = $10_1;
    HEAP32[global$13 + 68 >> 2] = $4_1;
    $2_1 = global$13;
    $0_1 = $16($1_1, $8_1, $9_1, $10_1, $4_1);
    HEAP32[$2_1 + 76 >> 2] = $0_1;
    HEAP32[global$13 + 80 >> 2] = $1_1;
    while (1) {
     HEAP32[global$13 + 40 >> 2] = $1_1;
     if (($2($1_1) | 0) > ($28_1 | 0)) {
      HEAP32[global$13 + 40 >> 2] = $1_1;
      $1($1_1, $28_1, 0);
      $28_1 = $28_1 + 1 | 0;
      continue;
     }
     break;
    };
    if (!$0_1) {
     break block
    }
    HEAP32[global$13 + 84 >> 2] = $0_1;
    while (1) {
     HEAP32[global$13 + 40 >> 2] = $0_1;
     if (($2($0_1) | 0) > ($23_1 | 0)) {
      HEAP32[global$13 + 40 >> 2] = $0_1;
      (wasm2js_i32$0 = $20_1 + $23_1 | 0, wasm2js_i32$1 = $0($0_1, $23_1)), HEAP8[wasm2js_i32$0 | 0] = wasm2js_i32$1;
      $23_1 = $23_1 + 1 | 0;
      continue;
     }
     break;
    };
    HEAP32[global$13 + 40 >> 2] = $0_1;
    $0_1 = $2($0_1);
    break block1;
   }
   $0_1 = -1;
  }
  global$13 = global$13 + 88 | 0;
  return $0_1 | 0;
 }
 
 function $55($0_1, $1_1, $2_1, $3_1, $4_1, $5_1) {
  $0_1 = $0_1 | 0;
  $1_1 = $1_1 | 0;
  $2_1 = $2_1 | 0;
  $3_1 = $3_1 | 0;
  $4_1 = $4_1 | 0;
  $5_1 = $5_1 | 0;
  var $6_1 = 0, $7_1 = 0;
  global$13 = global$13 - 80 | 0;
  $4();
  wasm2js_memory_fill(global$13, 0, 80);
  block : {
   if (($1_1 | 0) != 4 | ($5_1 | 0) != 16 | ($3_1 | 0) < 40) {
    break block
   }
   $6_1 = global$13;
   $7_1 = $7($0_1, $1_1);
   HEAP32[$6_1 >> 2] = $7_1;
   $0_1 = global$13;
   $6_1 = $7($2_1, $3_1);
   HEAP32[$0_1 + 4 >> 2] = $6_1;
   $0_1 = global$13;
   $4_1 = $7($4_1, $5_1);
   HEAP32[$0_1 + 8 >> 2] = $4_1;
   $0_1 = global$13;
   $2_1 = $3(46);
   HEAP32[$0_1 + 12 >> 2] = $2_1;
   $0_1 = 0;
   $5_1 = 0;
   while (1) {
    if (($5_1 | 0) < 22) {
     HEAP32[global$13 + 16 >> 2] = $2_1;
     $1_1 = $0_1;
     $0_1 = $0_1 + 1 | 0;
     $1($2_1, $1_1, $15(4e3, $5_1) & 255);
     $5_1 = $5_1 + 1 | 0;
     continue;
    }
    break;
   };
   $5_1 = 0;
   while (1) {
    if (($5_1 | 0) < 16) {
     HEAP32[global$13 + 16 >> 2] = $2_1;
     $1_1 = $0_1;
     $0_1 = $0_1 + 1 | 0;
     HEAP32[global$13 + 20 >> 2] = $4_1;
     $1($2_1, $1_1, $0($4_1, $5_1));
     $5_1 = $5_1 + 1 | 0;
     continue;
    }
    break;
   };
   $5_1 = 0;
   while (1) {
    if (($5_1 | 0) < 4) {
     HEAP32[global$13 + 16 >> 2] = $2_1;
     $1_1 = $0_1;
     $0_1 = $0_1 + 1 | 0;
     HEAP32[global$13 + 20 >> 2] = $7_1;
     $1($2_1, $1_1, $0($7_1, $5_1));
     $5_1 = $5_1 + 1 | 0;
     continue;
    }
    break;
   };
   HEAP32[global$13 + 16 >> 2] = $2_1;
   $1($2_1, $0_1, $3_1 >>> 24 | 0);
   HEAP32[global$13 + 16 >> 2] = $2_1;
   $0_1 = $0_1 + 1 | 0;
   $1_1 = $0_1 + 1 | 0;
   $1($2_1, $0_1, $3_1 >>> 16 & 255);
   HEAP32[global$13 + 16 >> 2] = $2_1;
   $1($2_1, $1_1, $3_1 >>> 8 & 255);
   HEAP32[global$13 + 16 >> 2] = $2_1;
   $1($2_1, $1_1 + 1 | 0, $3_1 & 255);
   $0_1 = global$13;
   $1_1 = $27($3_1);
   HEAP32[$0_1 + 24 >> 2] = $1_1;
   $0_1 = 0;
   while (1) {
    if (($0_1 | 0) < ($3_1 | 0)) {
     HEAP32[global$13 + 16 >> 2] = $1_1;
     $13($1_1, $0_1, $0_1);
     $0_1 = $0_1 + 1 | 0;
     continue;
    }
    break;
   };
   HEAP32[global$13 + 16 >> 2] = $2_1;
   $2_1 = $40($2_1);
   $0_1 = $3_1 - 1 | 0;
   while (1) {
    if (($0_1 | 0) > 0) {
     $2_1 = $39($2_1);
     $5_1 = ($2_1 >>> 0) % ($0_1 + 1 >>> 0) | 0;
     HEAP32[global$13 + 16 >> 2] = $1_1;
     $7_1 = $14($1_1, $0_1);
     HEAP32[global$13 + 16 >> 2] = $1_1;
     HEAP32[global$13 + 20 >> 2] = $1_1;
     $13($1_1, $0_1, $14($1_1, $5_1));
     HEAP32[global$13 + 16 >> 2] = $1_1;
     $13($1_1, $5_1, $7_1);
     $0_1 = $0_1 - 1 | 0;
     continue;
    }
    break;
   };
   $2_1 = global$13;
   $0_1 = $3($3_1);
   HEAP32[$2_1 + 28 >> 2] = $0_1;
   $2_1 = 0;
   while (1) {
    if (($2_1 | 0) < ($3_1 | 0)) {
     HEAP32[global$13 + 16 >> 2] = $0_1;
     HEAP32[global$13 + 20 >> 2] = $1_1;
     $5_1 = $14($1_1, $2_1);
     HEAP32[global$13 + 20 >> 2] = $6_1;
     $1($0_1, $5_1, $0($6_1, $2_1));
     $2_1 = $2_1 + 1 | 0;
     continue;
    }
    break;
   };
   HEAP32[global$13 + 16 >> 2] = $0_1;
   if (($0($0_1, 0) | 0) != 86) {
    $1_1 = 1
   } else {
    HEAP32[global$13 + 16 >> 2] = $0_1;
    $1_1 = ($0($0_1, 1) | 0) != 80;
   }
   if ($1_1) {
    $1_1 = 1
   } else {
    HEAP32[global$13 + 16 >> 2] = $0_1;
    $1_1 = ($0($0_1, 2) | 0) != 49;
   }
   if ($1_1) {
    break block
   }
   HEAP32[global$13 + 16 >> 2] = $0_1;
   if (($0($0_1, 3) | 0) != 1) {
    break block
   }
   $1_1 = global$13;
   $5_1 = $3(8);
   HEAP32[$1_1 + 32 >> 2] = $5_1;
   $1_1 = 0;
   while (1) {
    if (($1_1 | 0) < 8) {
     HEAP32[global$13 + 16 >> 2] = $5_1;
     HEAP32[global$13 + 20 >> 2] = $0_1;
     $1($5_1, $1_1, $0($0_1, $1_1 + 4 | 0));
     $1_1 = $1_1 + 1 | 0;
     continue;
    }
    break;
   };
   $1_1 = global$13;
   $7_1 = $3(12);
   HEAP32[$1_1 + 36 >> 2] = $7_1;
   $1_1 = 0;
   while (1) {
    if (($1_1 | 0) < 12) {
     HEAP32[global$13 + 16 >> 2] = $7_1;
     HEAP32[global$13 + 20 >> 2] = $0_1;
     $1($7_1, $1_1, $0($0_1, $1_1 + 12 | 0));
     $1_1 = $1_1 + 1 | 0;
     continue;
    }
    break;
   };
   $1_1 = global$13;
   $6_1 = $3(16);
   HEAP32[$1_1 + 40 >> 2] = $6_1;
   $1_1 = 0;
   while (1) {
    if (($1_1 | 0) < 16) {
     HEAP32[global$13 + 16 >> 2] = $6_1;
     HEAP32[global$13 + 20 >> 2] = $0_1;
     $1($6_1, $1_1, $0($0_1, $1_1 + 24 | 0));
     $1_1 = $1_1 + 1 | 0;
     continue;
    }
    break;
   };
   $1_1 = global$13;
   $2_1 = $3_1 - 40 | 0;
   $3_1 = $3($2_1);
   HEAP32[$1_1 + 44 >> 2] = $3_1;
   $1_1 = 0;
   while (1) {
    if (($1_1 | 0) < ($2_1 | 0)) {
     HEAP32[global$13 + 16 >> 2] = $3_1;
     HEAP32[global$13 + 20 >> 2] = $0_1;
     $1($3_1, $1_1, $0($0_1, $1_1 + 40 | 0));
     $1_1 = $1_1 + 1 | 0;
     continue;
    }
    break;
   };
   $0_1 = global$13;
   $1_1 = $3(128);
   HEAP32[$0_1 + 48 >> 2] = $1_1;
   $0_1 = 0;
   while (1) {
    if (($0_1 | 0) < 128) {
     HEAP32[global$13 + 16 >> 2] = $1_1;
     HEAP32[global$13 + 20 >> 2] = 2192;
     HEAP32[global$13 + 52 >> 2] = 2992;
     global$13 = global$13 - 4 | 0;
     $4();
     HEAP32[global$13 >> 2] = 0;
     HEAP32[global$13 >> 2] = 2992;
     if (HEAPU32[751] <= $0_1 >>> 0) {
      fimport$0(1440, 3856, 114, 42);
      wasm2js_trap();
     }
     HEAP32[global$13 >> 2] = 2992;
     global$13 = global$13 + 4 | 0;
     $2_1 = $9(2192, HEAP32[HEAP32[749] + ($0_1 << 2) >> 2]);
     HEAP32[global$13 + 20 >> 2] = 2400;
     $1($1_1, $0_1, ($9(2400, $0_1) ^ $2_1) & 255);
     $0_1 = $0_1 + 1 | 0;
     continue;
    }
    break;
   };
   $2_1 = global$13;
   $0_1 = $3(24);
   HEAP32[$2_1 + 56 >> 2] = $0_1;
   $2_1 = 0;
   while (1) {
    if (($2_1 | 0) < 16) {
     HEAP32[global$13 + 16 >> 2] = $0_1;
     HEAP32[global$13 + 20 >> 2] = $4_1;
     $1($0_1, $2_1, $0($4_1, $2_1));
     $2_1 = $2_1 + 1 | 0;
     continue;
    }
    break;
   };
   $2_1 = 0;
   while (1) {
    if (($2_1 | 0) < 8) {
     HEAP32[global$13 + 16 >> 2] = $0_1;
     HEAP32[global$13 + 20 >> 2] = $5_1;
     $1($0_1, $2_1 + 16 | 0, $0($5_1, $2_1));
     $2_1 = $2_1 + 1 | 0;
     continue;
    }
    break;
   };
   $2_1 = global$13;
   $5_1 = $3(21);
   HEAP32[$2_1 + 60 >> 2] = $5_1;
   $2_1 = 0;
   while (1) {
    if (($2_1 | 0) < 21) {
     HEAP32[global$13 + 16 >> 2] = $5_1;
     $1($5_1, $2_1, $15(4128, $2_1) & 255);
     $2_1 = $2_1 + 1 | 0;
     continue;
    }
    break;
   };
   HEAP32[global$13 + 16 >> 2] = $1_1;
   HEAP32[global$13 + 20 >> 2] = $0_1;
   HEAP32[global$13 + 52 >> 2] = $5_1;
   $2_1 = global$13;
   $0_1 = $25($1_1, $0_1, $5_1);
   HEAP32[$2_1 + 64 >> 2] = $0_1;
   $2_1 = 0;
   while (1) {
    if (($2_1 | 0) < 128) {
     HEAP32[global$13 + 16 >> 2] = $1_1;
     $1($1_1, $2_1, 0);
     $2_1 = $2_1 + 1 | 0;
     continue;
    }
    break;
   };
   HEAP32[global$13 + 16 >> 2] = $0_1;
   HEAP32[global$13 + 20 >> 2] = $7_1;
   HEAP32[global$13 + 52 >> 2] = $3_1;
   HEAP32[global$13 + 68 >> 2] = $6_1;
   HEAP32[global$13 + 72 >> 2] = $4_1;
   $1_1 = global$13;
   $2_1 = $16($0_1, $7_1, $3_1, $6_1, $4_1);
   HEAP32[$1_1 + 76 >> 2] = $2_1;
   $1_1 = 0;
   while (1) {
    HEAP32[global$13 + 16 >> 2] = $0_1;
    if (($2($0_1) | 0) > ($1_1 | 0)) {
     HEAP32[global$13 + 16 >> 2] = $0_1;
     $1($0_1, $1_1, 0);
     $1_1 = $1_1 + 1 | 0;
     continue;
    }
    break;
   };
   if (!$2_1) {
    global$12 = 0;
    break block;
   }
   global$11 = $2_1;
   global$12 = 1;
   $0_1 = global$11;
   HEAP32[global$13 + 16 >> 2] = $0_1;
   $0_1 = $2($0_1);
   global$13 = global$13 + 80 | 0;
   return $0_1 | 0;
  }
  global$13 = global$13 + 80 | 0;
  return -1;
 }
 
 function $56($0_1) {
  $0_1 = $0_1 | 0;
  var $1_1 = 0, $2_1 = 0, $3_1 = 0, $4_1 = 0, $5_1 = 0, $6_1 = 0, $7_1 = 0;
  global$13 = global$13 - 12 | 0;
  $4();
  $1_1 = global$13;
  HEAP32[$1_1 >> 2] = 0;
  HEAP32[$1_1 + 4 >> 2] = 0;
  HEAP32[global$13 + 8 >> 2] = 0;
  $2_1 = global$13;
  $5_1 = $3($0_1);
  HEAP32[$2_1 >> 2] = $5_1;
  $1_1 = global$0;
  HEAP32[global$13 + 4 >> 2] = $1_1;
  HEAP32[global$13 + 8 >> 2] = $5_1;
  global$13 = global$13 - 4 | 0;
  $4();
  HEAP32[global$13 >> 2] = 0;
  HEAP32[global$13 >> 2] = $1_1;
  $0_1 = HEAP32[$1_1 + 12 >> 2];
  $7_1 = $0_1 + 1 | 0;
  $2_1 = $7_1;
  global$13 = global$13 - 4 | 0;
  $4();
  HEAP32[global$13 >> 2] = 0;
  HEAP32[global$13 >> 2] = $1_1;
  $3_1 = HEAP32[$1_1 + 8 >> 2];
  if ($3_1 >>> 2 >>> 0 < $2_1 >>> 0) {
   if ($2_1 >>> 0 > 268435455) {
    fimport$0(1136, 3856, 19, 48);
    wasm2js_trap();
   }
   HEAP32[global$13 >> 2] = $1_1;
   $3_1 = $3_1 << 1;
   $3_1 = $3_1 >>> 0 >= 1073741820 ? 1073741820 : $3_1;
   $2_1 = ($2_1 >>> 0 <= 8 ? 8 : $2_1) << 2;
   $6_1 = $2_1 >>> 0 < $3_1 >>> 0 ? $3_1 : $2_1;
   $3_1 = HEAP32[$1_1 >> 2];
   $4_1 = $3_1 - 20 | 0;
   block : {
    if ($6_1 >>> 0 <= (HEAP32[$4_1 >> 2] & -4) - 16 >>> 0) {
     HEAP32[$4_1 + 16 >> 2] = $6_1;
     $2_1 = $3_1;
     break block;
    }
    $2_1 = $11($6_1, HEAP32[$4_1 + 12 >> 2]);
    $4_1 = HEAP32[$4_1 + 16 >> 2];
    wasm2js_memory_copy($2_1, $3_1, $6_1 >>> 0 < $4_1 >>> 0 ? $6_1 : $4_1);
   }
   if (($2_1 | 0) != ($3_1 | 0)) {
    HEAP32[$1_1 >> 2] = $2_1;
    HEAP32[$1_1 + 4 >> 2] = $2_1;
    $17($1_1, $2_1, 0);
   }
   HEAP32[$1_1 + 8 >> 2] = $6_1;
  }
  global$13 = global$13 + 4 | 0;
  HEAP32[global$13 >> 2] = $1_1;
  HEAP32[HEAP32[$1_1 + 4 >> 2] + ($0_1 << 2) >> 2] = $5_1;
  $17($1_1, $5_1, 1);
  HEAP32[global$13 >> 2] = $1_1;
  HEAP32[$1_1 + 12 >> 2] = $7_1;
  global$13 = global$13 + 4 | 0;
  HEAP32[global$13 + 4 >> 2] = $5_1;
  global$13 = global$13 + 12 | 0;
  return HEAP32[$5_1 + 4 >> 2];
 }
 
 function $57() {
  var $0_1 = 0, $1_1 = 0;
  global$13 = global$13 - 4 | 0;
  $4();
  HEAP32[global$13 >> 2] = 0;
  $0_1 = global$13;
  $1_1 = $11(0, 1);
  HEAP32[$0_1 >> 2] = $1_1;
  $0_1 = $11(16, 5);
  HEAP32[$0_1 >> 2] = $1_1;
  $17($0_1, $1_1, 0);
  HEAP32[$0_1 + 4 >> 2] = $1_1;
  HEAP32[$0_1 + 8 >> 2] = 0;
  HEAP32[$0_1 + 12 >> 2] = 0;
  global$13 = global$13 + 4 | 0;
  global$0 = $0_1;
 }
 
 function $58($0_1, $1_1, $2_1) {
  $0_1 = $0_1 | 0;
  $1_1 = $1_1 | 0;
  $2_1 = $2_1 | 0;
  HEAP8[$0_1 + $1_1 | 0] = $2_1;
 }
 
 function $59($0_1, $1_1) {
  $0_1 = $0_1 | 0;
  $1_1 = $1_1 | 0;
  return HEAPU8[$0_1 + $1_1 | 0];
 }
 
 function $60() {
  var $0_1 = 0, $1_1 = 0;
  global$13 = global$13 - 4 | 0;
  $4();
  HEAP32[global$13 >> 2] = 0;
  while (1) {
   $0_1 = global$11;
   HEAP32[global$13 >> 2] = $0_1;
   if (($2($0_1) | 0) > ($1_1 | 0)) {
    $0_1 = global$11;
    HEAP32[global$13 >> 2] = $0_1;
    $1($0_1, $1_1, 0);
    $1_1 = $1_1 + 1 | 0;
    continue;
   }
   break;
  };
  global$11 = $3(0);
  global$12 = 0;
  global$13 = global$13 + 4 | 0;
 }
 
 function __wasm_ctz_i32($0_1) {
  if ($0_1) {
   return 31 - Math_clz32($0_1 ^ $0_1 - 1) | 0
  }
  return 32;
 }
 
 function __wasm_rotl_i32($0_1) {
  var $1_1 = 0;
  $1_1 = $0_1 & 31;
  $0_1 = 0 - $0_1 & 31;
  return (-1 >>> $1_1 & -2) << $1_1 | (-1 << $0_1 & -2) >>> $0_1;
 }
 
 bufferView = HEAPU8;
 initActiveSegments(imports);
 $46();
 function __wasm_memory_size() {
  return buffer.byteLength / 65536 | 0;
 }
 
 function __wasm_memory_grow(pagesToAdd) {
  pagesToAdd = pagesToAdd | 0;
  var oldPages = __wasm_memory_size() | 0;
  var newPages = oldPages + pagesToAdd | 0;
  if ((oldPages < newPages) && (newPages < 65536)) {
   var newBuffer = new ArrayBuffer(Math_imul(newPages, 65536));
   var newHEAP8 = new Int8Array(newBuffer);
   newHEAP8.set(HEAP8);
   HEAP8 = new Int8Array(newBuffer);
   HEAP16 = new Int16Array(newBuffer);
   HEAP32 = new Int32Array(newBuffer);
   HEAPU8 = new Uint8Array(newBuffer);
   HEAPU16 = new Uint16Array(newBuffer);
   HEAPU32 = new Uint32Array(newBuffer);
   HEAPF32 = new Float32Array(newBuffer);
   HEAPF64 = new Float64Array(newBuffer);
   buffer = newBuffer;
   bufferView = HEAPU8;
  }
  return oldPages;
 }
 
 return {
  "_nEwT": $56, 
  "_kgeC": $57, 
  "_iFma": $58, 
  "_EG0j": $59, 
  "_qv4w": $55, 
  "_skyr": $54, 
  "_4qKw": $60, 
  "_vcUe": $53, 
  "memory": Object.create(Object.prototype, {
   "grow": {
    "value": __wasm_memory_grow
   }, 
   "buffer": {
    "get": function () {
     return buffer;
    }
    
   }
  })
 };
}


return asmFunc({env:{abort:function(){throw new Error("wasm abort");}}});
}
