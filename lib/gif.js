// Minimal animated GIF encoder: uniform 3-3-2 colour palette, LZW compression.
// frames: [{rgba:Uint8ClampedArray, width, height}], delayCs per frame.
function lzwEncode(indices,minCodeSize){
  const clear=1<<minCodeSize,end=clear+1;
  let codeSize=minCodeSize+1,nextCode=end+1;
  let dict=new Map();
  const reset=()=>{dict=new Map();for(let i=0;i<clear;i++)dict.set(String(i),i);nextCode=end+1;codeSize=minCodeSize+1};
  reset();
  const out=[];let bitBuffer=0,bitCount=0;
  const emit=code=>{bitBuffer|=code<<bitCount;bitCount+=codeSize;while(bitCount>=8){out.push(bitBuffer&0xff);bitBuffer>>=8;bitCount-=8}};
  emit(clear);
  let prefix=[indices[0]];
  for(let i=1;i<indices.length;i++){
    const k=indices[i];const joined=prefix.concat(k);const key=joined.join(",");
    if(dict.has(key)){prefix=joined}
    else{
      emit(dict.get(prefix.join(",")));
      if(nextCode<4096){dict.set(key,nextCode++);if(nextCode-1>=(1<<codeSize)&&codeSize<12)codeSize++}
      else{emit(clear);reset()}
      prefix=[k];
    }
  }
  emit(dict.get(prefix.join(",")));emit(end);
  if(bitCount>0)out.push(bitBuffer&0xff);
  return out;
}
export function encodeGif(frames,delayCs=10){
  const {width,height}=frames[0];
  const bytes=[];
  const pushStr=s=>{for(const c of s)bytes.push(c.charCodeAt(0))};
  const push16=v=>{bytes.push(v&0xff,(v>>8)&0xff)};
  pushStr("GIF89a");push16(width);push16(height);
  bytes.push(0xf7,0,0); // 256-colour global palette
  for(let i=0;i<256;i++){const r=((i>>5)&7)*255/7,g=((i>>2)&7)*255/7,b=(i&3)*255/3;bytes.push(Math.round(r),Math.round(g),Math.round(b))}
  pushStr("!\xff\x0bNETSCAPE2.0\x03\x01\x00\x00\x00"); // loop forever
  for(const frame of frames){
    bytes.push(0x21,0xf9,4,0);push16(delayCs);bytes.push(0,0); // graphic control
    bytes.push(0x2c);push16(0);push16(0);push16(width);push16(height);bytes.push(0);
    const indices=new Uint8Array(width*height);
    for(let i=0;i<width*height;i++){
      const r=frame.rgba[i*4],g=frame.rgba[i*4+1],b=frame.rgba[i*4+2];
      indices[i]=((r>>5)<<5)|((g>>5)<<2)|(b>>6);
    }
    const compressed=lzwEncode(indices,8);
    bytes.push(8);
    for(let i=0;i<compressed.length;i+=255){const chunk=compressed.slice(i,i+255);bytes.push(chunk.length,...chunk)}
    bytes.push(0);
  }
  bytes.push(0x3b);
  return new Uint8Array(bytes);
}
