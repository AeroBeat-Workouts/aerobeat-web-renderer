// @ts-check
// Native supplied curves from approved V6, assembly commit8a155b34. No contour interpolation.
import { flowPose, boxingPose, footPose, transitionIconScale } from './transition-cue-model.js';
export const transitionLabels=Object.freeze({flow:'FLOW',boxing:'BOXING',left:'TURN LEFT',right:'TURN RIGHT',stance:'SWITCH STANCE'});
export const transitionPalettes=Object.freeze({aqua:['#39dcff','#ff639c','#101c2c'],winter:['#dcefff','#e9ca86','#10243d'],newyear:['#ffd972','#f79cc9','#251c39']});
export const saberPath='M -.19 -2.46 Q -.19 -2.65 0 -2.65 Q .19 -2.65 .19 -2.46 L .19 -1.76 L .29 -1.76 L .29 -1.36 L .155 -1.36 L .155 2.42 Q .155 2.65 0 2.65 Q -.155 2.65 -.155 2.42 L -.155 -1.36 L -.29 -1.36 L -.29 -1.76 L -.19 -1.76 Z';
export const gloveSource={matrix:[.51801,-.51801,.51801,.51801,-9.17666,256.23149],paths:[
`M313.74 0.08 C320.28 0.08 326.83 0.08 333.37 0.08 C336.17 1.92 341.48 1.51 344.82 2.31 C353.17 4.33 361.41 6.79 369.36 10.07
C395.16 20.73 419.4 38.39 437.75 59.51 C452.91 76.97 465.97 96.38 474.86 117.74 C481.89 134.64 486.42 151.91 489.77 169.95
C491.96 181.75 491.93 194.32 491.2 206.26 C487.43 267.86 449.54 317.26 407.2 359.28 C392.25 374.11 377.86 390.75 360.61 402.9
C343.34 415.07 321.9 420.97 300.89 421.2 C281.78 421.41 267.94 415.65 249.61 425.24 C240.69 429.9 233.82 437.88 226.76 444.87
C212.76 458.74 198.58 472.47 184.58 486.38 C177.94 492.97 171.38 500.98 163.29 505.78 C159.34 508.12 154.74 509.96 150.23 510.87
C147.85 511.34 145.34 511.12 143.05 511.92 C142.58 511.92 142.1 511.92 141.63 511.92 C135.11 509.89 129.26 510.24 122.88 506.7
C111.32 500.26 102.97 488.53 93.75 479.25 C76.51 461.89 59.88 443.91 42.82 426.39 C27.63 410.78 15.34 397.25 22.16 373.45
C25.41 362.1 33.97 354.32 41.72 345.88 C59.4 326.64 82.91 307.95 85.91 280.31 C88.16 259.6 78.3 245.37 77.08 225.61
C74.77 188.29 85.82 148.16 107.79 117.86 C119.36 101.91 133.28 86.95 153.14 82.26 C161.73 80.22 172.44 81.11 180.66 84.2
C186.35 86.35 192.58 91.83 197.18 95.76 C210.32 106.98 222.69 118.71 234.48 131.41 C241 138.42 247.68 145.5 253.24 153.3
C259.94 162.7 266.84 172.86 268.78 184.47 C274.1 216.29 236.01 241.77 207.84 241.86 C199.6 241.88 191.29 240.06 184.18 235.9
C180.9 233.98 178.03 230.35 174.64 228.93 C169.45 232.81 164.26 236.69 159.08 240.57 C160.1 244.69 170.54 251.3 174.32 253.27
C187.64 260.21 202.95 263.09 218.03 260.72 C222.49 260.02 226.99 259.08 231.31 257.79 C234 256.99 236.87 255.16 239.64 255.06
C262.45 282.15 293.2 299.15 327.54 306.14 C335.56 307.78 349.96 310.37 357.77 308.37 C357.75 301.67 357.73 294.96 357.71 288.26
C348.14 287.3 338.71 287.68 329.17 285.94 C310.07 282.46 292.1 273.72 276.56 262.3 C272.11 259.02 259.49 249.09 257.67 244.31
C260.47 240.69 265.33 237.99 268.72 234.82 C276.36 227.66 283.11 218.7 286.76 208.88 C300.27 172.58 269.38 137.96 246.16 113.66
C239.58 106.79 233.04 99.53 225.81 93.33 C220.78 89.03 215.99 84.38 210.76 80.32 C207.6 77.86 203.34 75.39 200.93 72.24
C203.18 66.29 213.89 56.28 218.66 51.51 C237.05 33.09 259.32 18.76 283.37 9.13 C290.31 6.35 297.67 3.99 304.92 2.13 C307.53 1.45 311.58 1.57 313.74 0.08 Z`,
'M122.27 342.21C117.52 346.98 112.76 351.76 108.01 356.53C128.5 376.91 149 397.3 169.5 417.68C174.02 412.8 178.54 407.93 183.06 403.05C162.8 382.77 142.53 362.49 122.27 342.21Z',
'M95.15 370.3C90.44 375.06 85.72 379.82 81 384.58C101.46 404.95 121.92 425.32 142.38 445.68C146.92 440.9 151.46 436.12 156 431.34C135.72 411 115.43 390.65 95.15 370.3Z']};
export const footPaths=[
'm 82.487094,0.22818741 c 7.95,-0.38 15.59,0.29 23.340006,1.99999999 46.87,10.3399996 65.18,62.0399996 69.63,104.4200026 1.04,9.92 1.46,20.27 0.39,30.22 -1.25,11.73 -2.91,23.28 -6.29,34.57 -4.89,16.31 -9.02,32.83 -13.94,49.13 -2.57,8.5 -4.24,17.19 -14.31,19.41 -7.16,1.58 -19.44,0.2 -27.12,0.2 -19.240006,0.01 -38.500006,0.15 -57.740006,0.03 -9.06,-0.05 -21.9,2.7 -29.01,-4.22 -4.02,-3.91 -5,-9.44 -6.35,-14.64 -3.1,-11.86 -6.77,-23.57 -10.05,-35.38 -3.7999993,-13.64 -8.5199993,-27.4 -9.6999993,-41.66 -0.87000002,-10.55 -1.63000002,-21.16 -0.95000002,-31.78 C 3.0070947,72.068187 18.587094,22.528187 59.327094,5.9481874 c 7.25,-2.95 15.26,-5.33999999 23.16,-5.71999999 z',
'M 37.097094,280.30819 c 9.16,-1.52 19.65,-0.23 28.93,-0.14 16.05,0.16 32.11,0 48.160006,0.01 8.53,0 23.1,-2.08 30.42,2.29 7.78,4.64 7.7,12.79 7.7,20.83 0,15.02 -1.27,28.8 -9.11,41.9 -26.89,44.91 -96.160006,39.69 -114.720006,-9.7 -4.27,-11.33 -4.16,-22.57 -4.23,-34.53 -0.05,-8.95 2.36,-18.92 12.85,-20.66 z'];
export const arrowSource={matrix:[.61095,.61095,-.61095,.61095,260.18947,-39.75283],path:'M290.64 179.78C293.16 184.73 301.54 191.19 305.71 195.32C317.05 206.56 328.36 217.85 339.61 229.19C375.3 265.16 410.74 301.52 447.13 336.77C467.62 356.62 491.66 376.46 480.27 408.47C478.56 413.26 476.22 417.82 472.97 421.78C465.18 431.25 455.6 439.44 447 448.17C432.85 462.53 418.79 481.1 397.21 482.87C375.15 484.68 363.07 473.5 348.7 459.05C340.77 451.08 332.85 443.1 324.85 435.2C292.87 403.64 260.84 372 229.44 339.86C218.19 328.35 206.67 317.12 195.32 305.71C190.54 300.9 185.78 294.74 180.25 290.86C178.05 291.55 176.15 294.19 174.53 295.87C170.33 300.23 165.97 304.45 161.67 308.72C146.43 323.87 131.45 339.29 116.07 354.3C107.95 362.23 98.51 376.3 85.33 369.89C77.31 365.98 76.78 358.37 75.56 350.55C73.25 335.78 71.71 320.85 69.81 306.02C64.18 262.23 58.27 218.47 52.79 174.64C50.23 154.22 47.03 133.85 44.84 113.39C43.11 97.22 41.06 80.81 38.48 64.75C37.2 56.77 35.33 47.57 42.15 41.46C48.76 35.54 57.1 37.22 65.13 38.53C80.44 41.03 96.02 41.93 111.29 44.64C135.73 48.98 160.79 50.88 185.4 54.17C222.61 59.16 259.81 64.7 297.12 68.92C313.96 70.82 331.1 72.62 347.78 75.55C356.53 77.08 364.79 77.96 367.79 87.82C371.48 99.91 358.66 108.85 351.37 116.4C337.82 130.44 324.45 144.66 310.76 158.58C305.59 163.84 293.94 173.99 290.64 179.78Z'};
/** Paths are created lazily only with a real Canvas implementation. */
let paths;
function nativePaths(){return paths??=( {saber:new Path2D(saberPath),glove:new Path2D(gloveSource.paths.join(' ')),foot:new Path2D(footPaths.join(' ')),arrow:new Path2D(arrowSource.path)} );}
/** @param {CanvasRenderingContext2D|OffscreenCanvasRenderingContext2D} ctx @param {string} kind @param {number} phase @param {'aqua'|'winter'|'newyear'} theme @param {number} boxingDurationMs */
export function paintTransitionSign(ctx,kind,phase,theme,boxingDurationMs){
 const colors=transitionPalettes[theme],art=nativePaths();ctx.save();ctx.scale(transitionIconScale(theme),transitionIconScale(theme));ctx.lineJoin='round';ctx.lineCap='round';
 if(kind==='flow'){for(const h of flowPose(phase).hands){ctx.save();ctx.translate(h.x,h.y);ctx.rotate(h.angle);ctx.scale(h.scale,h.scale);ctx.translate(0,-h.pivotY);ctx.strokeStyle=colors[2];ctx.lineWidth=.085;ctx.stroke(art.saber);ctx.fillStyle=colors[h.sign<0?0:1];ctx.fill(art.saber,'evenodd');ctx.restore();}}
 else if(kind==='boxing'){for(const h of [...boxingPose(phase,theme,boxingDurationMs).hands].sort((a,b)=>b.depth-a.depth)){ctx.save();ctx.translate(h.x,h.y);ctx.scale(-h.sign*h.scale,h.scale);ctx.scale(.008,-.008);ctx.translate(-256,-256);ctx.transform(.../** @type {[number,number,number,number,number,number]} */(gloveSource.matrix));ctx.fillStyle=colors[h.sign<0?0:1];ctx.fill(art.glove,'evenodd');ctx.restore();}}
 else if(kind==='stance'){for(const sign of [-1,1]){const f=footPose(sign,phase);ctx.save();ctx.translate(f.x*.9,.55+f.y*.9);ctx.rotate(f.angle);ctx.scale(-sign*.9*.0064,-.9*.0064);ctx.translate(-88.298415,-188.026505);ctx.fillStyle=colors[sign<0?0:1];ctx.fill(art.foot,'evenodd');ctx.restore();}}
 else {const direction=kind==='left'?-1:1,travel=(1-Math.cos(phase*2*Math.PI))/2;ctx.save();ctx.translate(direction*travel*.65*.95,.55);ctx.scale(direction*.95,.95);ctx.transform(0,-.0064,-.0064,0,256*.0064,256*.0064);ctx.transform(.../** @type {[number,number,number,number,number,number]} */(arrowSource.matrix));ctx.fillStyle=colors[0];ctx.fill(art.arrow,'evenodd');ctx.restore();}
 const text=transitionLabels[kind];let fontSize=.66;ctx.font=`700 ${fontSize}px Arial, sans-serif`;const width=ctx.measureText(text).width;if(width>4.9)fontSize*=4.9/width;
 ctx.save();ctx.scale(1,-1);ctx.font=`700 ${fontSize}px Arial, sans-serif`;ctx.textAlign='center';ctx.textBaseline='middle';ctx.lineWidth=.09;ctx.strokeStyle='#05080c';ctx.fillStyle='#ffffff';ctx.strokeText(text,0,2);ctx.fillText(text,0,2);ctx.restore();ctx.restore();
}
