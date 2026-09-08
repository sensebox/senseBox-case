"""Import exact SVG paths from a checked-out paulas-drafts branch.
Usage: python scripts/import-sensebox-layouts.py /path/to/lasercut
Requires numpy and svgpathtools. Runtime has no Python dependency.
"""
import sys,json,re,subprocess,pathlib,xml.etree.ElementTree as ET
import numpy as np
from svgpathtools import parse_path
from svgpathtools.path import transform
root=pathlib.Path(sys.argv[1]); branch=subprocess.check_output(['git','branch','--show-current'],cwd=root,text=True).strip()
assert branch=='paulas-drafts', 'Import only paulas-drafts'
commit=subprocess.check_output(['git','rev-parse','HEAD'],cwd=root,text=True).strip()
def matrix(value):
 m=np.eye(3)
 for kind,args in re.findall(r'(matrix|translate)\(([^)]+)\)',value):
  v=[float(n) for n in re.split('[ ,]+',args.strip())]
  if kind=='matrix':a,b,c,d,e,f=v;n=np.array([[a,c,e],[b,d,f],[0,0,1]])
  else:n=np.array([[1,0,v[0]],[0,1,v[1] if len(v)>1 else 0],[0,0,1]])
  m=m@n
 return m
catalog=[]
for file in sorted((root/'Layouts').glob('*.svg')):
 svg=ET.parse(file).getroot();vb=[float(v) for v in svg.attrib['viewBox'].split()];assert svg.attrib['width'].endswith('mm')
 unit=float(svg.attrib['width'][:-2])/vb[2];paths=[]
 def walk(el,parent):
  m=parent@matrix(el.attrib.get('transform',''))
  if el.tag.endswith('}path'):paths.append(transform(parse_path(el.attrib['d']),m))
  for child in el:walk(child,m)
 walk(svg,np.diag([unit,unit,1]))
 bb=[p.bbox() for p in paths];xmin=min(v[0] for v in bb);xmax=max(v[1] for v in bb);ymin=min(v[2] for v in bb);ymax=max(v[3] for v in bb)
 item={'id':file.stem,'name':file.stem.replace('-holes','').replace('_',' '),'width':xmax-xmin,'height':ymax-ymin,'file':file.name,'paths':[]}
 for path in paths:
  path=transform(path,np.array([[1,0,-xmin],[0,1,-ymin],[0,0,1]]));x0,x1,y0,y1=path.bbox();cx=(x0+x1)/2;cy=(y0+y1)/2
  # All seven source patterns consist of near-circular mounting holes.
  pts=[]
  for seg in path:
   for i in range(12 if seg.__class__.__name__!='Line' else 1):
    z=seg.point(i/(12 if seg.__class__.__name__!='Line' else 1));pts.append([z.real,z.imag])
  radius=(x1-x0+y1-y0)/4
  assert max(abs(((x-cx)**2+(y-cy)**2)**.5-radius) for x,y in pts)<.01
  item['paths'].append({'d':path.d(),'points':pts,'cx':cx,'cy':cy,'radius':radius})
 catalog.append(item)
output={'repository':'https://github.com/sensebox/lasercut','branch':branch,'commit':commit,'patterns':catalog}
pathlib.Path('src/cutout-catalog.json').write_text(json.dumps(output,separators=(',',':')))
print([(x['name'],round(x['width'],3),round(x['height'],3),len(x['paths'])) for x in catalog])
