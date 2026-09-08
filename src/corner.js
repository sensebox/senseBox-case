// Original profile: 3 mm slots from 1.75 to 4.75; 4 mm screw bores.
export function cornerDimensions(p){
 const scale=p.cornerSize/11,slot=p.thickness+(p.cornerClearance||0),delta=slot-3*scale;
 return {scale,slot,delta,footprint:p.cornerSize+delta,setback:p.overlap+delta,screwInset:p.inset+delta/2,wallOffset:1.75*scale+(p.cornerClearance||0)/2,interior:1.75*scale+(p.cornerClearance||0)/2+p.thickness};
}
export function transformCornerVertex(p,[x,y,z]){
 const {scale,delta,slot}=cornerDimensions(p);
 // Bore vertices are the 2 mm radius rings at each end. Translate their
 // centres without stretching the circular cross section as thickness changes.
 if(Math.abs(Math.hypot(x-4.5,y-4.5)-2)<.0001){x=x*scale+delta/2;y=y*scale+delta/2;}
 else{const map=v=>v<=1.75?v*scale:v>=4.75?v*scale+delta:1.75*scale+(v-1.75)*slot/3;x=map(x);y=map(y);}
 z=z<=7?z:z>=43?p.height-(50-z):7+(z-7)*(p.height-14)/36;
 return [x,y,z];
}
