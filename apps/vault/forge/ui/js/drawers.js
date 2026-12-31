'use strict';
// Drawer-system documents are versioned independently from labels so old label files
// keep their existing shape and migration path.
const DRAWER_SCHEMA = 1;
const DRAWER_PRESETS = [
  ['sleeved', 'Standard sleeved card', 67, 93],
  ['toploader', 'Toploader', 76, 100],
  ['custom', 'Custom', 76, 100],
];
const DRAWER_HANDLES = [['loop', 'Curved pull'], ['square', 'Square pull'], ['angled', 'Angled pull'], ['bar', 'Bar'], ['knob', 'Knob'], ['purchased', 'Purchased knob'], ['recessed', 'Recessed grip'], ['none', 'No handle']];
const RETIRED_DRAWER_HANDLES = new Set(['bar','knob','recessed']);
const hasPrintedDrawerHandle = d => d.handle !== 'none' && d.handle !== 'purchased';
const DRAWER_CARD_PREVIEWS = [['auto','Automatic'], ['toploader','Toploader'], ['sleeve','Sleeve'], ['card','Card only']];
const DRAWER_CARD_SIZES = {
  toploader: {h:100,w:76,d:1.6},
  sleeve: {h:91,w:66,d:0.3},
  card: {h:88,w:63,d:0.6}
};
const CARD_BACK_FILES = /*CARD_BACK_FILES*/ [];
const CARD_BACK_ALIASES = new Map([
  ['Back-WUBRG.png', ['__builtin_wubrg','WUBRG',0]],
  ['Alpha_Card_Back.jpeg', ['__builtin_alpha','Alpha',1]],
  ['fdc-2-sol-ring.png', ['file:fdc-2-sol-ring.png','Sol Ring',2]]
]);
const DRAWER_CARD_IMAGES = CARD_BACK_FILES.map(entry => {
  const file = typeof entry === 'string' ? entry : entry.file;
  const [id, name, order] = CARD_BACK_ALIASES.get(file) ||
    ['file:'+file, file.replace(/\.[^.]+$/, '').replace(/[-_]+/g, ' ').replace(/\b[a-z]/g, ch => ch.toUpperCase()), 3];
  return {id,name,order,url:entry.url || '/card-backs/'+encodeURIComponent(file)};
}).sort((a,b) => a.order-b.order || a.name.localeCompare(b.name));
const DRAWER_CARD_BACKS = [...DRAWER_CARD_IMAGES.map(image => [image.id,image.name]), ['', 'Generic']];
// a card of the card database, chosen in Vault, which also hands over its picture
const previewCardId = image => /^card:([\w-]{1,100})$/.exec(String(image))?.[1] || '';
const drawerCardImageKnown = image => DRAWER_CARD_BACKS.some(([id]) => id === image) || !!previewCardId(image);
const defaultDrawerCardBack = DRAWER_CARD_IMAGES.some(image => image.id === '__builtin_wubrg') ? '__builtin_wubrg' : '';
const drawerCardPreview = d => d.cardPreviewType === 'auto' ? (d.preset === 'sleeved' ? 'sleeve' : 'toploader') : d.cardPreviewType;
const DRAWER_LABEL_MODES = [['holder', 'Removable label holder'], ['none', 'No label']];
const DRAWER_FIT_MODES = [['fit', 'Scale to fit'], ['original', 'Keep original size']];
const DRAWER_HOUSINGS = [['modular', 'Separate stackable housings'], ['single', 'One housing']];
const DRAWER_PRINT_MODES = [['warn', 'Warn me'], ['split', 'Split them']];

function drawerDefaults(source = null) {
  const firstLabel = typeof PROJECT !== 'undefined' && PROJECT ? { labelId: activeDesignId('label') } : source && source.kind !== 'drawers' ? { label: clone(source), labelId: '', labelName: 'Current open label' } : null;
  const doc = {
    kind: 'drawers', schema: DRAWER_SCHEMA, name: 'Card drawer system',
    drawers: { wood: woodDefaults(),
      preset: 'toploader', width: 76.7, depth: 220, height: 75,
      objectWidth: 76, objectHeight: 100, objectClearance: 0.35, aboveCardClearance: 5, clearanceSizing: true, orientation: 'vertical', autoWallHeight: true, wallHeightRatio: 0.65, objectSizing: true,
      columns: 2, rows: 1, housing: 'single',
      shelf: 'none', shelfHandles: 'out', shelfWidth: 400, shelfHeight: 300, shelfDepth: 300, shelfWall: 0, shelfGuide: 0,
      wall: 3.5, housingWall: 3, gridfinityTop: false, gridfinityBottom: false, drawerRearWall: 3.5, housingRearWall: 3.5, housingRearWallBase: 3.5, drawerSlot: 1, housingSlot: palette().length >= 8 ? 8 : Math.min(2,palette().length), floor: 2, clearance: 0.35, connectorClearance: 0.3,
      frontExtraWidth: 10, frontExtraHeight: 41.62, frontThickness: 4, frontOverlap: true, alignFront: true, frontGap: 0.2, recessFront: true, recessFrame: false, frameWidth: 1,
      perforation: { floor: 'hex', sides: 'solid', w: 8.28, h: 6.35, cx: 9.1, cy: 8.06, stagger: true, border: 2 },
      outsideCorner: 'round', outsideRadius: 1, insideCorner: 'round', insideRim: 'round', insideRadius: 1,
      frontEdge: 'square', frontEdgeSize: 1, frontCornerRadius: 0, handleFillet: 1, autoEdges: true,
      slotCount: 0, slotStart: 20, slotSpacing: 20, slotWidth: 2.6, slotDepth: 1.5, slotHeight: 16, slotMode: 'even', slotPositions: [], dividerHeightMode: 'automatic', dividerExposedHeight: 10, dividerEdgeFit: true, dividerBottomOffset: 0.35,
      magnetCount: 0, magnetDiameter: 6, magnetThickness: 2, magnetTolerance: 0.1, magnetSkin: 0.6, showMagnets: true,
      cardPreviewType: 'auto', cardImage: defaultDrawerCardBack, sleeveColor: '#314783',
      cardOpacity: 100, sleeveOpacity: 100, toploaderOpacity: 45,
      handle: 'loop', handleWidth: 63, handleHeight: 6, handleDepth: 15.9,
      handleX: 0, handleZ: -45, handleAlignBottom: true, handleSlot: 1, handleCurve: 0, handleGrip: 0, handleEdgeBlend: 0,
      knobHoleDiameter: 4.5, knobSinkDiameter: 8, knobSinkDepth: 1.5, knobSeat: 'countersunk',
      labelMode: 'holder', labelFit: 'fit', holderSize: 'custom', labelWidth: 65, labelHeight: 85,
      autoFit: false, labelClearX: 0.1, labelClearY: 0.05, labelClearDepth: 0.01,
      holderLipWidth: 0, holderLipThickness: 0.8, holderBackThickness: 0.8, holderSlotGap: 2.4, holderThicknessLinked: true,
      labels: Array(2).fill(null).map((_, i) => i === 0 ? firstLabel : null),
      antiTipGuides: true, guideProjection: 2, guideGap: 0.4, guideSetback: 5, guideLeadIn: 3,
      connectors: false, pullOut: 8, depthDriver: 'housing',
      stopEnabled: false, stopRetainedDepth: 15, stopHoleDiameter: 4, stopPegFit: 0, stopPegSquare: false, stopPegFlange: true,
      jointEnabled: false, jointLeft: 'slot', jointRight: 'insert', jointBottom: 'slot', jointTop: 'insert',
      jointInsertDiameter: 5.6, jointInsertLength: 3.75, jointPilotDiameter: 5, jointPilotExtra: 0.3,
      jointScrewClearance: 3.4, jointHeadDiameter: 5.8, jointGrip: 2, jointSkin: 1.2,
      jointPocket: 'corner', jointCornerSize: 36, magnetRaise: 0,
      jointPocketLength: 14, jointPocketWidth: 8, jointOffsetX: 20, jointOffsetZ: 20, jointBlend: 'off',
      dowelEnabled: false, dowelLeft: 'slip', dowelRight: 'press', dowelBottom: 'slip', dowelTop: 'press',
      dowelDiameter: 6.35, dowelLength: 15.875, dowelPressUndersize: 0.2, dowelSlipOversize: 0.2,
      dowelSlipExtra: 0.3, dowelOffsetX: 30, dowelOffsetZ: 30,
      printer: { width: 350, depth: 320, height: 340, margin: 5, mode: 'warn' },
    },
  };
  applyDrawerObjectSizing(doc.drawers); fitDrawerFrontAttachments(doc.drawers); applyDrawerAutoEdges(doc.drawers);
  const depths=drawerDepthMetrics(doc.drawers);
  doc.drawers.housingDepth=depths.housing;
  doc.drawers.assemblyDepth=depths.assembly;
  return doc;
}
function newDrawerSystem(source = null) { return drawerDefaults(source); }
function drawerJointRearMinimum(d) {
  const skin = Number(d.jointSkin), pocketSkin = drawerPocketSkin(d);
  const edge = d.frontEdge==='square' ? 0 : Math.min(Number(d.frontEdgeSize),Number(d.housingWall)/2);
  return Math.ceil(Math.max(Number(d.jointHeadDiameter)+pocketSkin, Number(d.jointInsertDiameter)+2*skin+pocketSkin+2*edge) * 100) / 100;
}
// Material left between a screw pocket and the drawer opening. A large pocket needs more to stay stiff.
function drawerPocketSkin(d) { return d.jointPocket==='corner' ? Math.max(2,Number(d.jointSkin)) : Number(d.jointSkin); }
// The height of the rear magnets above the bottom of the tray. Corner pockets push them up.
function drawerMagnetZ(d) { return d.floor+d.height/2+(Number(d.magnetRaise)||0); }
function drawerDowelDiameter(d, kind) {
  return kind==='press' ? Number(d.dowelDiameter)-Number(d.dowelPressUndersize) : Number(d.dowelDiameter)+Number(d.dowelSlipOversize);
}
function drawerDowelRearMinimum(d) {
  const diameter=Math.max(Number(d.dowelDiameter),drawerDowelDiameter(d,'slip'));
  const edge=d.frontEdge==='square'?0:Math.min(Number(d.frontEdgeSize),Number(d.housingWall)/2);
  return Math.ceil((diameter+2*Number(d.jointSkin)+2*edge)*100)/100;
}
function drawerHardwareRearMinimum(d) {
  return Math.max(d.jointEnabled?drawerJointRearMinimum(d):0,d.dowelEnabled?drawerDowelRearMinimum(d):0);
}
function validateDrawerJoints(d) {
  if (typeof d.jointEnabled !== 'boolean') throw new Error('Choose a valid screw-joint setting.');
  if (typeof d.dowelEnabled !== 'boolean') throw new Error('Choose a valid dowel setting.');
  if (!d.jointEnabled && !d.dowelEnabled) return;
  if (!Number.isFinite(Number(d.jointSkin)) || d.jointSkin<0.8) throw new Error('Joint surrounding material must be at least 0.8 mm.');
  if (d.dowelEnabled) {
    for (const key of ['dowelLeft','dowelRight','dowelBottom','dowelTop'])
      if (!['none','press','slip'].includes(d[key])) throw new Error('Choose none, press fit, or slip fit for each dowel side.');
    for (const key of ['dowelDiameter','dowelLength','dowelOffsetX','dowelOffsetZ'])
      if (!Number.isFinite(Number(d[key])) || d[key]<=0) throw new Error(`${key}: enter a number above 0.`);
    for (const key of ['dowelPressUndersize','dowelSlipOversize','dowelSlipExtra'])
      if (!Number.isFinite(Number(d[key])) || d[key]<0) throw new Error(`${key}: enter 0 or a number above 0.`);
    if (drawerDowelDiameter(d,'press')<=0 || drawerDowelDiameter(d,'slip')>8)
      throw new Error('Dowel holes must be positive and no larger than 8 mm.');
  }
  if (d.housingRearWall + 1e-6 < drawerHardwareRearMinimum(d))
    throw new Error(`Housing joints need a rear wall of at least ${r2(drawerHardwareRearMinimum(d))} mm.`);
  if (!d.jointEnabled) return;
  if (!['corner','narrow'].includes(d.jointPocket)) throw new Error('Choose large corner pockets or narrow pockets.');
  if (!Number.isFinite(Number(d.jointCornerSize)) || d.jointCornerSize<DRAWER_CORNER_MIN || d.jointCornerSize>80) throw new Error(`Corner pocket size must be between ${DRAWER_CORNER_MIN} and 80 mm.`);
  if (!['off','round','chamfer'].includes(d.jointBlend)) throw new Error('Choose off, rounded, or chamfered pocket blending.');
  for (const key of ['jointLeft','jointRight','jointBottom','jointTop']) {
    if (!['none','insert','slot'].includes(d[key])) throw new Error('Choose none, an insert, or a screw pocket for each joint side.');
  }
  for (const key of ['jointInsertDiameter','jointInsertLength','jointPilotDiameter','jointScrewClearance',
    'jointHeadDiameter','jointGrip','jointSkin','jointPocketLength','jointPocketWidth','jointOffsetX','jointOffsetZ']) {
    if (!Number.isFinite(Number(d[key])) || Number(d[key]) <= 0) throw new Error(`${key}: enter a number above 0.`);
  }
  if (!Number.isFinite(Number(d.jointPilotExtra)) || d.jointPilotExtra < 0) throw new Error('Insert pilot extra depth must be non-negative.');
  if (d.jointPilotDiameter >= d.jointInsertDiameter || d.jointScrewClearance >= d.jointHeadDiameter ||
      d.jointPocketWidth < d.jointHeadDiameter || d.jointInsertLength < 3 || d.jointSkin < 0.8 ||
      d.jointPocketLength < d.jointHeadDiameter || d.jointInsertDiameter > 20 || d.jointHeadDiameter > 20 ||
      d.jointPocketWidth > 30 || d.jointPocketLength > 50 || d.jointGrip > 30 || d.jointPilotExtra > 10)
    throw new Error('Check the joint dimensions: the pilot must be smaller than the insert, the pocket must fit the head, and the insert must allow 3 mm engagement.');
}
function drawerJointMagnetBoxes(d, dims) {
  if (!d.magnetCount) return [];
  const cols = d.housing === 'single' ? d.columns : 1, rows = d.housing === 'single' ? d.rows : 1;
  const size = (d.magnetDiameter + 2*d.magnetTolerance) / 2, boxes = [];
  for (let c=0;c<cols;c++) for (let r=0;r<rows;r++) {
    const ox=d.housingWall+c*(dims.openW+d.housingWall)+d.clearance+(d.frontOverlap?0:d.frontExtraWidth/2);
    const z=d.housingWall+r*(dims.openH+d.housingWall)+d.clearance+drawerMagnetZ(d);
    for (const mx of drawerMagnetXs(d)) boxes.push({x0:ox+mx-size,x1:ox+mx+size,z0:z-size,z1:z+size});
  }
  return boxes;
}
const DRAWER_CORNER_MIN = 20;
// One large pocket in each back corner that has a screw. It covers both screws where two sides meet.
// Pockets start as large as chosen and shrink until the magnets, dowels and inserts fit beside them.
function drawerCornerLayout(d, dims, only = 0) {
  const width=d.housing==='single'?dims.housingW:dims.moduleW, height=d.housing==='single'?dims.housingH:dims.moduleH;
  const skin=Number(d.jointSkin), grip=Number(d.jointGrip), depth=Number(d.jointInsertLength)+Number(d.jointPilotExtra), head=Number(d.jointHeadDiameter);
  const magnets=drawerJointMagnetBoxes(d,dims), kind=side=>d['joint'+side];
  const start=side=>kind(side)==='slot'?grip:kind(side)==='insert'?depth+skin:Math.max(2,skin);
  const overlaps=(a,b)=>a.x0 < b.x1+skin-1e-6 && a.x1+skin-1e-6 > b.x0 && a.z0 < b.z1+skin-1e-6 && a.z1+skin-1e-6 > b.z0;
  const clear=(boxes,others)=>!boxes.some(a=>others.some(b=>overlaps(a,b)));
  const at=(side,position,reach,radius)=>side==='Left'?{x0:0,x1:reach,z0:position-radius,z1:position+radius}:
    side==='Right'?{x0:width-reach,x1:width,z0:position-radius,z1:position+radius}:
    side==='Bottom'?{x0:position-radius,x1:position+radius,z0:0,z1:reach}:{x0:position-radius,x1:position+radius,z0:height-reach,z1:height};
  const dowels=(sides,limit)=>{
    const used=d.dowelEnabled?sides.filter(side=>d['dowel'+side]!=='none'):[];
    if(!used.length) return [{offset:0,features:[]}];
    const out=[];
    for(let offset=Number(d.dowelOffsetX);offset<limit/2;offset+=0.5) {
      const features=used.flatMap(side=>[offset,limit-offset].map(position=>{
        const fit=d['dowel'+side], reach=Number(d.dowelLength)/2+(fit==='slip'?Number(d.dowelSlipExtra):0);
        return {side,kind:fit,position,box:at(side,position,reach,Math.max(Number(d.dowelDiameter),drawerDowelDiameter(d,fit))/2)};
      }));
      if(!features.some((f,i)=>features.slice(i+1).some(g=>overlaps(f.box,g.box)))) out.push({offset,features});
    }
    return out;
  };
  const alongX=dowels(['Bottom','Top'],width), alongZ=dowels(['Left','Right'],height);
  const sizes=only?[only]:Array.from({length:Math.floor(d.jointCornerSize-DRAWER_CORNER_MIN)+1},(_,i)=>d.jointCornerSize-i);
  for(const size of sizes) {
    const end=grip+size, offsetX=(Math.max(start('Left'),start('Right'))+end)/2, offsetZ=(Math.max(start('Bottom'),start('Top'))+end)/2;
    if(end-offsetX<head/2+1 || end-offsetZ<head/2+1) break;
    const pockets=[];
    for(const h of ['Left','Right']) for(const v of ['Bottom','Top']) {
      if(kind(h)!=='slot' && kind(v)!=='slot') continue;
      pockets.push({side:h+v,kind:'pocket',box:{x0:h==='Left'?start(h):width-end,x1:h==='Left'?end:width-start(h),z0:v==='Bottom'?start(v):height-end,z1:v==='Bottom'?end:height-start(v)}});
    }
    const screws=['Left','Right','Bottom','Top'].filter(side=>kind(side)!=='none').flatMap(side=>{
      const limit=side==='Left'||side==='Right'?height:width, offset=side==='Left'||side==='Right'?offsetZ:offsetX, slot=kind(side)==='slot';
      return [offset,limit-offset].map(position=>({side,kind:kind(side),position,box:at(side,position,slot?grip:depth,(slot?Number(d.jointScrewClearance):Number(d.jointInsertDiameter))/2)}));
    });
    const boxes=pockets.map(p=>p.box), inserts=screws.filter(f=>f.kind==='insert').map(f=>f.box), solid=[...boxes,...inserts];
    if(boxes.some((b,i)=>!clear([b],boxes.slice(i+1))) || !clear(boxes,inserts) || !clear(solid,magnets) || inserts.some((b,i)=>!clear([b],inserts.slice(i+1)))) continue;
    const beside=[...solid,...screws.filter(f=>f.kind==='slot').map(f=>f.box),...magnets];
    for(const dx of alongX) {
      if(!clear(dx.features.map(f=>f.box),beside)) continue;
      for(const dz of alongZ) if(clear(dz.features.map(f=>f.box),[...beside,...dx.features.map(f=>f.box)]))
        return {features:screws.concat(dx.features,dz.features),pockets,size,offsetX,offsetZ,dowelOffsetX:dx.offset,dowelOffsetZ:dz.offset};
    }
  }
  return null;
}
// Raises the rear magnets just enough to make room for the largest corner pockets.
function placeDrawerMagnets(d) {
  d.magnetRaise=0;
  if(!d.magnetCount || !d.jointEnabled || d.jointPocket!=='corner') return;
  const highest=d.height/2-(d.magnetDiameter+2*d.magnetTolerance)/2-d.magnetSkin-Math.max(d.insideRadius,d.outsideRadius);
  const dims=drawerDimensions(d);
  for(let size=Number(d.jointCornerSize);size>=DRAWER_CORNER_MIN;size--) for(let raise=0;raise<=highest;raise+=0.5) {
    d.magnetRaise=raise;
    if(drawerCornerLayout(d,dims,size)) return;
  }
  d.magnetRaise=0;
}
function drawerJointLayout(d, dims) {
  if (d.jointEnabled && d.jointPocket==='corner') {
    const layout=drawerCornerLayout(d,dims);
    if(layout) return layout;
    throw new Error('Large corner pockets do not fit this housing. Choose narrow pockets, or make the housing larger.');
  }
  const width=d.housing==='single'?dims.housingW:dims.moduleW, height=d.housing==='single'?dims.housingH:dims.moduleH;
  const magnets=drawerJointMagnetBoxes(d,dims), skin=Number(d.jointSkin);
  const overlaps=(a,b)=>a.x0 < b.x1+skin && a.x1+skin > b.x0 && a.z0 < b.z1+skin && a.z1+skin > b.z0;
  function sideFeatures(prefix, side, offset) {
    const kind=d[prefix+'Enabled']?d[prefix+side]:'none', vertical=side==='Left'||side==='Right', max=vertical?height:width;
    if(kind==='none') return [];
    const extent=prefix==='dowel'?Number(d.dowelLength)/2+(kind==='slip'?Number(d.dowelSlipExtra):0):
      kind==='insert'?Number(d.jointInsertLength)+Number(d.jointPilotExtra):Number(d.jointGrip)+Number(d.jointPocketLength);
    const radius=(prefix==='dowel'?Math.max(Number(d.dowelDiameter),drawerDowelDiameter(d,kind)):
      kind==='insert'?Number(d.jointInsertDiameter):Number(d.jointPocketWidth))/2;
    return [offset,max-offset].map(position=>{
      let box;
      if(side==='Left') box={x0:0,x1:extent,z0:position-radius,z1:position+radius};
      else if(side==='Right') box={x0:width-extent,x1:width,z0:position-radius,z1:position+radius};
      else if(side==='Bottom') box={x0:position-radius,x1:position+radius,z0:0,z1:extent};
      else box={x0:position-radius,x1:position+radius,z0:height-extent,z1:height};
      return {side,kind,position,box};
    });
  }
  function options(prefix, sides, initial, limit) {
    if (!d[prefix+'Enabled'] || sides.every(side=>d[prefix+side]==='none')) return [{offset:Number(initial),features:[]}];
    const out=[];
    for(let offset=Math.max(0,Number(initial));offset<limit/2;offset+=1) {
      const features=sides.flatMap(side=>sideFeatures(prefix,side,offset));
      if(features.some(f=>f.box.x0 < -1e-6 || f.box.z0 < -1e-6 || f.box.x1 > width+1e-6 || f.box.z1 > height+1e-6 ||
          (f.side==='Left' && f.box.x1>width-skin) || (f.side==='Right' && f.box.x0<skin) ||
          (f.side==='Bottom' && f.box.z1>height-skin) || (f.side==='Top' && f.box.z0<skin) ||
          (f.side==='Left'||f.side==='Right' ? f.box.z0 < skin || f.box.z1 > height-skin : f.box.x0 < skin || f.box.x1 > width-skin) ||
          magnets.some(m=>overlaps(f.box,m)))) continue;
      if(features.some((f,i)=>features.slice(i+1).some(g=>overlaps(f.box,g.box)))) continue;
      out.push({offset,features});
    }
    return out;
  }
  const horizontal=options('joint',['Bottom','Top'],d.jointOffsetX,width);
  const vertical=options('joint',['Left','Right'],d.jointOffsetZ,height);
  const dowelHorizontal=options('dowel',['Bottom','Top'],d.dowelOffsetX,width);
  const dowelVertical=options('dowel',['Left','Right'],d.dowelOffsetZ,height);
  const collide=(a,b)=>a.some(f=>b.some(g=>overlaps(f.box,g.box)));
  for(const x of horizontal) for(const z of vertical) {
    if(collide(x.features,z.features)) continue;
    const screws=x.features.concat(z.features);
    for (const dx of dowelHorizontal) {
      if(collide(screws,dx.features)) continue;
      for (const dz of dowelVertical) {
        if(!collide(screws,dz.features) && !collide(dx.features,dz.features))
          return {features:screws.concat(dx.features,dz.features),offsetX:x.offset,offsetZ:z.offset,dowelOffsetX:dx.offset,dowelOffsetZ:dz.offset};
      }
    }
  }
  throw new Error('Housing joints cannot fit without colliding with magnets, other joints, or housing edges. Adjust the corner offsets or joint dimensions.');
}
function drawerJointBlendSize(d,dims,layout) {
  const slots=layout.features.filter(f=>f.kind==='slot');
  if (layout.pockets || !d.jointEnabled || d.jointBlend==='off' || !slots.length) return 0;
  const width=d.housing==='single'?dims.housingW:dims.moduleW, height=d.housing==='single'?dims.housingH:dims.moduleH;
  const skin=Number(d.jointSkin), magnets=drawerJointMagnetBoxes(d,dims);
  const bottom=d.jointSkin;
  if (d.jointPocketLength<=d.jointHeadDiameter) return 0;
  const overlaps=(a,b)=>a.x0 < b.x1+skin && a.x1+skin > b.x0 && a.z0 < b.z1+skin && a.z1+skin > b.z0;
  const safe=size=>{
    const boxes=layout.features.map(f=>{
      const b=f.box;
      if(f.kind!=='slot') return b;
      return f.side==='Left'||f.side==='Right'?
        {...b,z0:b.z0-size,z1:b.z1+size}:{...b,x0:b.x0-size,x1:b.x1+size};
    });
    return layout.features.every((f,i)=>{
      if(f.kind!=='slot') return true;
      const b=boxes[i], vertical=f.side==='Left'||f.side==='Right';
      if(vertical?(b.z0<skin||b.z1>height-skin):(b.x0<skin||b.x1>width-skin)) return false;
      return !magnets.some(m=>overlaps(b,m)) && !boxes.some((other,j)=>i!==j && overlaps(b,other));
    });
  };
  let low=0, high=d.housingRearWall-bottom;
  for(let i=0;i<32;i++) {const mid=(low+high)/2;if(safe(mid)) low=mid;else high=mid;}
  return Math.max(0,Math.floor((low+1e-8)*100)/100);
}
function drawerSlotGap(d) { return (d.depth-d.slotCount*d.slotWidth)/(d.slotCount+1); }
function drawerSlotPositions(d) {
  if(d.slotMode === 'individual') return d.slotPositions.slice(0,d.slotCount);
  const gap=drawerSlotGap(d);
  return Array.from({length:d.slotCount},(_,i)=>gap+d.slotWidth/2+i*(gap+d.slotWidth));
}
function normalizeDrawerSystem(doc) {
  const d = drawerDefaults();
  if (!doc || typeof doc !== 'object') throw new Error('The saved drawer system is not an object.');
  const version=Number(doc.schema||0);
  if(!Number.isInteger(version)||version<0)throw new Error('The saved drawer design is damaged and cannot be opened.');
  if(version>DRAWER_SCHEMA)throw new Error('This drawer design was made by a newer version of Kartotek. Update Kartotek to open it.');
  const out = Object.assign({}, d, doc, { kind: 'drawers', schema: DRAWER_SCHEMA });
  out.drawers = Object.assign({}, d.drawers, doc.drawers || {});
  out.drawers.wood = normalizeWood(doc.drawers?.wood);
  out.drawers.connectors = false;
  if (out.drawers.preset === 'catalog') out.drawers.preset = 'custom';
  for (const key of ['cardWidth','cardHeight','cardThickness']) delete out.drawers[key];
  if (doc.drawers?.insideRim === undefined && doc.drawers?.insideCorner === 'chamfer') out.drawers.insideRim = 'chamfer';
  if (!drawerCardImageKnown(doc.drawers?.cardImage)) out.drawers.cardImage = '';
  out.drawers.cardImageName = previewCardId(out.drawers.cardImage) ? String(doc.drawers.cardImageName || 'Chosen card').slice(0, 200) : '';
  if (!doc.drawers || !Object.prototype.hasOwnProperty.call(doc.drawers, 'housingSlot')) out.drawers.housingSlot = 1;
  if (doc.drawers && !Object.prototype.hasOwnProperty.call(doc.drawers, 'wallHeightRatio')) out.drawers.wallHeightRatio=0.75;
  if (doc.drawers && !Object.prototype.hasOwnProperty.call(doc.drawers, 'aboveCardClearance')) out.drawers.aboveCardClearance=0;
  if (doc.drawers && !Object.prototype.hasOwnProperty.call(doc.drawers, 'clearanceSizing')) out.drawers.clearanceSizing=false;
  if (doc.drawers?.antiTipGuides === undefined) out.drawers.antiTipGuides = false;
  if (doc.drawers && !Object.prototype.hasOwnProperty.call(doc.drawers, 'stopPegFit'))
    out.drawers.stopPegFit = r2(4 - Number(out.drawers.stopHoleDiameter));
  if (doc.drawers?.stopEnabled) {
    for (const [key,value] of Object.entries({guideProjection:3,guideGap:0.3,guideSetback:1,guideLeadIn:2}))
      if (doc.drawers[key] === undefined) out.drawers[key] = value;
  }
  if (!doc.drawers?.dividerHeightMode) out.drawers.dividerHeightMode = 'manual';
  if (doc.drawers && !Object.prototype.hasOwnProperty.call(doc.drawers, 'dividerExposedHeight')) out.drawers.dividerExposedHeight=0;
  if (!doc.drawers || !Object.prototype.hasOwnProperty.call(doc.drawers, 'dividerBottomOffset')) out.drawers.dividerBottomOffset=Number(out.drawers.clearance);
  if (doc.drawers && !Object.prototype.hasOwnProperty.call(doc.drawers, 'dividerEdgeFit')) out.drawers.dividerEdgeFit=false;
  if (doc.drawers && !Object.prototype.hasOwnProperty.call(doc.drawers, 'handleAlignBottom')) out.drawers.handleAlignBottom=false;
  out.drawers.housingWall = Number(out.drawers.housingWall);
  delete out.drawers.frontSurroundThickness;
  if (doc.drawers && !Object.prototype.hasOwnProperty.call(doc.drawers, 'dividerExposedHeight') && out.drawers.slotMode==='even') {
    out.drawers.slotPositions=Array.from({length:out.drawers.slotCount},(_,i)=>out.drawers.slotStart+i*out.drawers.slotSpacing);
    out.drawers.slotMode='individual';
  }
  if (!doc.drawers || !Object.prototype.hasOwnProperty.call(doc.drawers, 'objectSizing')) out.drawers.objectSizing=false;
  if (doc.drawers && !Object.prototype.hasOwnProperty.call(doc.drawers, 'drawerRearWall')) out.drawers.drawerRearWall = out.drawers.wall;
  if (doc.drawers && !Object.prototype.hasOwnProperty.call(doc.drawers, 'housingRearWall')) out.drawers.housingRearWall = out.drawers.frontOverlap ? Math.max(out.drawers.wall,2*out.drawers.frontThickness+out.drawers.clearance) : out.drawers.wall;
  if (doc.drawers && !Object.prototype.hasOwnProperty.call(doc.drawers, 'holderBackThickness')) {
    out.drawers.holderBackThickness = 0.5;
    out.drawers.holderSlotGap = out.drawers.frontThickness - out.drawers.holderBackThickness - out.drawers.holderLipThickness;
    out.drawers.holderThicknessLinked = false;
  }
  out.drawers.printer = Object.assign({}, d.drawers.printer, doc.drawers && doc.drawers.printer || {});
  out.drawers.perforation = Object.assign({}, d.drawers.perforation, doc.drawers && doc.drawers.perforation || { floor: 'solid', sides: 'solid' });
  if (!doc.drawers || !Object.prototype.hasOwnProperty.call(doc.drawers, 'frontExtraWidth')) out.drawers.frontExtraWidth = 0;
  if (!doc.drawers || !Object.prototype.hasOwnProperty.call(doc.drawers, 'frontExtraHeight')) out.drawers.frontExtraHeight = 0;
  if (!doc.drawers || !Object.prototype.hasOwnProperty.call(doc.drawers, 'frontOverlap')) out.drawers.frontOverlap = false;
  if (!doc.drawers || !Object.prototype.hasOwnProperty.call(doc.drawers, 'alignFront')) out.drawers.alignFront = false;
  if (!doc.drawers || !Object.prototype.hasOwnProperty.call(doc.drawers, 'recessFront')) out.drawers.recessFront = false;
  if (!doc.drawers || !Object.prototype.hasOwnProperty.call(doc.drawers, 'outsideRadius')) out.drawers.outsideRadius = 0;
  if (!doc.drawers || !Object.prototype.hasOwnProperty.call(doc.drawers, 'insideRadius')) out.drawers.insideRadius = 0;
  if (!doc.drawers || !Object.prototype.hasOwnProperty.call(doc.drawers, 'labelClearDepth')) out.drawers.labelClearDepth = 0;
  if (!doc.drawers || !Object.prototype.hasOwnProperty.call(doc.drawers, 'depthDriver')) {
    const depths=drawerDepthMetrics(out.drawers);
    out.drawers.depthDriver='housing'; out.drawers.housingDepth=depths.housing; out.drawers.assemblyDepth=depths.assembly;
  }
  if (!doc.drawers || !Object.prototype.hasOwnProperty.call(doc.drawers, 'housingRearWallBase')) {
    out.drawers.housingRearWallBase=out.drawers.housingRearWall;
  }
  if (doc.drawers && !Object.prototype.hasOwnProperty.call(doc.drawers, 'jointPocket')) {
    const d=out.drawers;
    if (d.jointEnabled) {
      placeDrawerMagnets(d);
      if (!drawerCornerLayout(d,drawerDimensions(d))) d.jointPocket='narrow';
    }
  }
  if (out.drawers.magnetCount) {
    const d=out.drawers, thickness=d.magnetThickness+2*d.magnetTolerance+2*d.magnetSkin;
    const housingThickness = Math.max(thickness, drawerHardwareRearMinimum(d));
    if(d.drawerRearWall!==thickness || d.housingRearWall!==housingThickness) {
      d.drawerRearWall=thickness; d.housingRearWall=housingThickness; syncDrawerDepth(d);
    }
  }
  if ((out.drawers.jointEnabled || out.drawers.dowelEnabled) && out.drawers.housingRearWall < drawerHardwareRearMinimum(out.drawers)) {
    out.drawers.housingRearWall = drawerHardwareRearMinimum(out.drawers);
    syncDrawerDepth(out.drawers);
  }
  const count = Math.max(1, Math.min(DRAWER_COUNT_MAX, Math.floor(Number(out.drawers.columns) * Number(out.drawers.rows)) || 1));
  out.drawers.labels = Array.from({ length: count }, (_, i) => {
    const item = out.drawers.labels && out.drawers.labels[i];
    if (!item || typeof item !== 'object') return null;
    if (item.label && typeof item.label === 'object') return { label: item.label, labelId: '', labelName: item.labelName || 'Saved label' };
    return typeof item.labelId === 'string' && item.labelId ? { labelId: item.labelId } : null;
  });
  if(out.drawers.frontOverlap&&out.drawers.alignFront&&out.drawers.recessFront&&!out.drawers.recessFrame) fitDrawerFrontAttachments(out.drawers);
  return out;
}
function validateDrawerSystem(d) {
  const positive = ['width', 'depth', 'height', 'wall', 'drawerRearWall', 'housingRearWall', 'housingRearWallBase', 'floor', 'clearance', 'frontThickness', 'handleWidth', 'handleHeight', 'handleDepth', 'labelWidth', 'labelHeight'];
  for (const k of positive) {
    const v = Number(d[k]);
    if (!Number.isFinite(v) || v <= 0) throw new Error(`${k}: enter a number above 0.`);
  }
  validateDrawerJoints(d);
  if (!Number.isFinite(Number(d.pullOut)) || d.pullOut<0) throw new Error('Drawer pull-out must be a non-negative number.');
  if (!Number.isFinite(Number(d.objectWidth)) || d.objectWidth<=0 || !Number.isFinite(Number(d.objectHeight)) || d.objectHeight<=0 || !Number.isFinite(Number(d.objectClearance)) || d.objectClearance<0 || !['vertical','horizontal'].includes(d.orientation) || typeof d.autoWallHeight!=='boolean' || typeof d.objectSizing!=='boolean') throw new Error('Choose valid object dimensions, orientation and clearance.');
  if (!Number.isFinite(Number(d.aboveCardClearance)) || d.aboveCardClearance<0 || typeof d.clearanceSizing!=='boolean' || !Number.isFinite(Number(d.wallHeightRatio)) || d.wallHeightRatio<=0 || d.wallHeightRatio>1) throw new Error('Enter 0 or more for the space above the card and a valid wall height ratio.');
  if (!Number.isFinite(Number(d.dividerBottomOffset)) || (d.slotCount && (d.dividerBottomOffset<drawerDividerOffsetLimits(d)[0]-1e-9 || d.dividerBottomOffset>drawerDividerOffsetLimits(d)[1]+1e-9)))
    throw new Error(`Divider bottom offset must be between the drawer clearance (${r2(drawerDividerOffsetLimits(d)[0])} mm) and the bottom of the grooves (${r2(drawerDividerOffsetLimits(d)[1])} mm).`);
  if (!['automatic', 'manual'].includes(d.dividerHeightMode)) throw new Error('Choose a divider height mode.');
  if (!Number.isFinite(Number(d.dividerExposedHeight)) || d.dividerExposedHeight<0 || d.dividerExposedHeight>300 || typeof d.dividerEdgeFit!=='boolean' || typeof d.handleAlignBottom!=='boolean') throw new Error('Choose a valid divider exposed height and handle alignment.');
  if (!Number.isFinite(Number(d.housingWall)) || d.housingWall < 0.8 || d.housingWall > 10) throw new Error('Housing wall thickness must be between 0.8 and 10 mm.');
  if (typeof d.gridfinityTop !== 'boolean' || typeof d.gridfinityBottom !== 'boolean') throw new Error('Choose valid Gridfinity top and bottom settings.');
  if (d.gridfinityTop || d.gridfinityBottom) {
    const dims = drawerDimensions(d), width = d.housing === 'modular' ? dims.moduleW : dims.housingW;
    if (width < 42 || dims.moduleD < 42) throw new Error('Gridfinity requires a housing at least 42 mm wide and 42 mm deep.');
    if ((d.jointEnabled && (d.jointTop !== 'none' || d.jointBottom !== 'none')) ||
        (d.dowelEnabled && (d.dowelTop !== 'none' || d.dowelBottom !== 'none')))
      throw new Error('Gridfinity cannot be combined with top or bottom screw or dowel joints. Set those joint sides to None.');
  }
  if (!['housing','assembly'].includes(d.depthDriver) || !Number.isFinite(Number(d.housingDepth)) || !Number.isFinite(Number(d.assemblyDepth)) || d.housingDepth<=0 || d.assemblyDepth<=0) throw new Error('Choose a valid housing or overall assembly depth.');
  if(d.width>500||d.depth>500||d.height>300)throw new Error('Interior dimensions are limited to 500 mm in width and depth and 300 mm in height.');
  for(const k of ['handleX','handleZ'])if(!Number.isFinite(Number(d[k])))throw new Error(`${k}: enter a number.`);
  if (!Number.isFinite(Number(d.handleCurve)) || d.handleCurve < 0 || d.handleCurve > 0.5) throw new Error('Handle curve must be between 0 and 0.5.');
  if (!Number.isFinite(Number(d.handleGrip)) || d.handleGrip < 0 || (d.handleGrip > 0 && d.handleGrip < 0.5)) throw new Error('Grip width must be 0 (automatic) or at least 0.5 mm.');
  if (d.handle==='loop' && d.handleGrip > 0 && d.handleGrip > Math.min(d.handleWidth/3,d.handleDepth*2/3)) throw new Error('Grip width is too large for the handle width or projection.');
  if (['square','angled'].includes(d.handle) && d.handleGrip > 0 && d.handleGrip > Math.min(d.handleWidth/4,d.handleDepth/2)) throw new Error('Grip width is too large for this pull. Reduce grip width or increase handle width and projection.');
  if (d.handle==='loop') {
    const r=d.handleGrip ? d.handleGrip/2 : Math.min(d.handleHeight/2,d.handleWidth/6,d.handleDepth/3);
    const a=d.handleWidth/2-r, b=d.handleDepth-r, curve=Number(d.handleCurve);
    for (let i=0;i<=128;i++) {
      const theta=Math.PI*i/128, s=Math.sin(theta), c=Math.cos(theta), s2=s*s;
      const g=1+curve*(3*s2-5*s2*s2), gp=curve*(6*s-20*s*s2)*c;
      const dx=-a*s, dy=-b*c*g, ddx=-a*c, ddy=b*s*g-b*c*gp;
      if (r*Math.abs(dx*ddy-dy*ddx)/Math.pow(Math.hypot(dx,dy),3)>=0.8) throw new Error('Grip is too wide for this curve. Reduce grip width or adjust handle width and projection.');
    }
  }
  if (!Number.isFinite(Number(d.holderLipWidth)) || d.holderLipWidth < 0 || (d.holderLipWidth > 0 && d.holderLipWidth < 0.2)) throw new Error('Holder lip width must be 0 (automatic) or at least 0.2 mm.');
  if (d.labelMode==='holder' && d.holderLipWidth > Math.min(d.labelWidth,d.labelHeight)/4) throw new Error('Holder lip width must not exceed one quarter of the holder width or height.');
  if (d.labelMode === 'holder') {
    if (!['custom','toploader'].includes(d.holderSize)) throw new Error('Choose a holder size preset.');
    const limit = drawerHolderWidthLimit(d);
    if (d.labelWidth > limit+1e-6) throw new Error(`Holder width must be at most ${limit} mm for this front face and its edges.`);
  }
  if (!Number.isFinite(Number(d.holderLipThickness)) || d.holderLipThickness < 0.2 || d.holderLipThickness > 5) throw new Error('Holder lip thickness must be between 0.2 and 5 mm.');
  if (!Number.isFinite(Number(d.holderBackThickness)) || d.holderBackThickness < 0.2 || d.holderBackThickness > 5) throw new Error('Holder back thickness must be between 0.2 and 5 mm.');
  if (!Number.isFinite(Number(d.holderSlotGap)) || (d.labelMode==='holder' && d.holderSlotGap < 0.7)) throw new Error('Label slot gap must be at least 0.7 mm.');
  if (typeof d.holderThicknessLinked !== 'boolean') throw new Error('Choose a valid holder thickness link setting.');
  if(typeof d.autoFit!=='boolean') throw new Error('Choose a valid automatic sizing setting.');
  for(const k of ['labelClearX','labelClearY','labelClearDepth']) if(!Number.isFinite(Number(d[k])) || d[k]<0) throw new Error('Label clearances must be 0 or more.');
  for (const k of ['frontExtraWidth', 'frontExtraHeight']) if (!Number.isFinite(Number(d[k])) || Number(d[k]) < 0 || Number(d[k]) > 300) throw new Error(`${k} must be between 0 and 300 mm.`);
  if (!Number.isFinite(Number(d.frontGap)) || d.frontGap<0 || d.frontGap>=d.frontThickness) throw new Error('Front edge gap must be non-negative and less than the front thickness.');
  if (typeof d.frontOverlap !== 'boolean' || typeof d.alignFront !== 'boolean' || typeof d.recessFront !== 'boolean' || typeof d.recessFrame !== 'boolean') throw new Error('Choose a valid front overlap, alignment and front position.');
  if (drawerFrameActive(d) && (!Number.isFinite(Number(d.frameWidth)) || d.frameWidth<0.4 || Number(d.frameWidth)+d.frontGap>=d.housingWall/2)) throw new Error('Frame width must be at least 0.4 mm, and Frame width plus Front edge gap must be less than half of Housing wall thickness.');
  if (d.frontOverlap && d.frontExtraHeight < d.frontThickness+d.clearance) throw new Error('Increase extra front height to leave room for the top overlap and drawer clearance.');
  for (const k of ['outsideCorner','insideCorner','insideRim']) if (!['round','chamfer'].includes(d[k])) throw new Error('Choose a rounded or chamfered drawer edge style.');
  for (const k of ['outsideRadius','insideRadius']) if (!Number.isFinite(Number(d[k])) || d[k]<0 || d[k]>d.wall) throw new Error('Corner sizes must be between 0 and the wall thickness.');
  if ((d.outsideRadius>0 || d.insideRadius>0) && Number(d.outsideRadius)+Number(d.insideRadius)>d.wall-0.4) throw new Error('Inside and outside edge sizes must leave at least 0.4 mm of wall at the rim.');
  if (d.insideRadius*2>=Math.min(d.width,d.depth) || Math.max(d.insideRadius,d.outsideRadius)>=d.height) throw new Error('Drawer edge sizes are too large for the interior dimensions.');
  if (!Number.isSafeInteger(Number(d.slotCount)) || d.slotCount<0 || d.slotCount>(d.depth+0.5)/(Number(d.slotWidth)+0.5)) throw new Error('Divider slot count must be a whole number that fits within the drawer depth.');
  if (!['even','individual'].includes(d.slotMode) || !Array.isArray(d.slotPositions)) throw new Error('Choose a valid divider slot position mode.');
  for (const k of ['slotStart','slotSpacing','slotWidth','slotDepth','slotHeight']) if (!Number.isFinite(Number(d[k])) || d[k]<=0) throw new Error(`${k}: enter a number above 0.`);
  if (d.slotCount) {
    if (d.slotWidth<0.5 || d.slotDepth>d.wall-0.4 || d.slotHeight>d.height-0.5) throw new Error('Divider slots need at least 0.5 mm width and must leave 0.4 mm of wall and 0.5 mm above the floor.');
    if (d.slotDepth<=d.insideRadius || d.slotHeight<=Math.max(d.insideRadius,d.outsideRadius)) throw new Error('Divider slots must be deeper than the inside edge and taller than both edge sizes.');
    const positions=drawerSlotPositions(d).map(Number).sort((a,b)=>a-b);
    if (positions.length!==d.slotCount || positions.some(v=>!Number.isFinite(v))) throw new Error('Enter a number for the position of each divider slot.');
    if (positions.some((v,i)=>i>0 && v-positions[i-1]<d.slotWidth+0.5)) throw new Error('Increase divider slot spacing to leave material between slots.');
    if (positions[0]-d.slotWidth/2<=d.insideRadius+0.001 || positions[positions.length-1]+d.slotWidth/2>=d.depth-d.insideRadius-0.001) throw new Error('Divider slots must fit between the inside corners of the drawer.');
  }
  if (!Number.isSafeInteger(Number(d.magnetCount)) || d.magnetCount<0) throw new Error('Magnet quantity must be a non-negative whole number.');
  for (const k of ['magnetDiameter','magnetThickness','magnetSkin']) if (!Number.isFinite(Number(d[k])) || d[k]<=0) throw new Error(`${k} must be greater than zero.`);
  if (!DRAWER_CARD_PREVIEWS.some(([id]) => id === d.cardPreviewType)) throw new Error('Choose a card preview type.');
  if (!drawerCardImageKnown(d.cardImage)) throw new Error('Choose a card, a card back or Generic.');
  if ([d.cardOpacity, d.sleeveOpacity, d.toploaderOpacity].some(value => !Number.isFinite(value) || value < 0 || value > 100)) {
    throw new Error('Card preview opacity must be from 0 to 100%.');
  }
  if (!/^#[0-9a-f]{6}$/i.test(d.sleeveColor)) throw new Error('Choose a valid sleeve color.');
  if (![d.drawerSlot,d.housingSlot,d.handleSlot].every(n=>Number.isSafeInteger(n) && n>=1)) throw new Error('Choose valid drawer, housing and handle filament slots.');
  if (!Number.isFinite(Number(d.magnetTolerance)) || d.magnetTolerance<0 || d.magnetSkin<0.2 || typeof d.showMagnets!=='boolean') throw new Error('Use a non-negative magnet clearance and a wall over the magnet of at least 0.2 mm.');
  if (d.magnetCount) {
    const side=d.magnetDiameter+2*d.magnetTolerance, thick=d.magnetThickness+2*d.magnetTolerance;
    if (thick+2*d.magnetSkin>Math.min(d.drawerRearWall,d.housingRearWall) || side+2*d.magnetSkin>d.height || d.width/(d.magnetCount+1)<side+2*d.magnetSkin) throw new Error('Magnets need more rear wall thickness, interior width or height for their pockets and enclosing skin.');
  }
  const pattern = d.perforation;
  if (!pattern || !Object.prototype.hasOwnProperty.call(PATTERNS,pattern.floor) || !Object.prototype.hasOwnProperty.call(PATTERNS,pattern.sides)) throw new Error('Choose a supported drawer perforation pattern.');
  for (const k of ['w', 'h', 'cx', 'cy', 'border']) if (!Number.isFinite(Number(pattern[k])) || Number(pattern[k]) < (k === 'border' ? 1 : 2)) throw new Error(`Perforation ${k} must be at least ${k === 'border' ? 1 : 2} mm.`);
  if (pattern.floor !== 'solid' || pattern.sides !== 'solid') {
    if (Math.max(d.insideRadius,d.outsideRadius)>pattern.border) throw new Error('Increase the perforation border or reduce the drawer edge sizes.');
    const cells = (Math.ceil(d.depth / pattern.cx) + 4) * (Math.ceil(Math.max(d.width, d.height) / pattern.cy) + 4);
    if (cells > 2500) throw new Error('The drawer perforation pattern has too many holes. Increase spacing.');
  }
  if (d.width < 5 || d.depth < 5 || d.height < 3) throw new Error('Interior width and depth must be at least 5 mm and interior height at least 3 mm.');
  if (d.wall > 10 || d.drawerRearWall > 30 || d.housingRearWall > 30 || d.housingRearWallBase > 30 || d.floor > 10 || d.clearance > 5) throw new Error('Wall, floor, or clearance is outside the supported range.');
  if (!Number.isInteger(Number(d.columns)) || d.columns < 1 || d.columns > DRAWER_GRID_MAX ||
      !Number.isInteger(Number(d.rows)) || d.rows < 1 || d.rows > DRAWER_GRID_MAX) {
    throw new Error(`Rows and columns must be whole numbers from 1 to ${DRAWER_GRID_MAX}.`);
  }
  if (d.columns*d.rows > DRAWER_COUNT_MAX) throw new Error(`One project holds at most ${DRAWER_COUNT_MAX} drawers.`);
  validateDrawerShelf(d);
  if (!['modular', 'single'].includes(d.housing) || !DRAWER_HANDLES.some(x => x[0] === d.handle) ||
      !DRAWER_LABEL_MODES.some(x => x[0] === d.labelMode) || !DRAWER_FIT_MODES.some(x => x[0] === d.labelFit)) {
    throw new Error('Choose a supported housing, handle, label, and label-fit option.');
  }
  if (!['square','round','chamfer'].includes(d.frontEdge) || typeof d.autoEdges !== 'boolean') throw new Error('Choose a valid front edge style.');
  for (const k of ['frontEdgeSize','frontCornerRadius','handleFillet']) if (!Number.isFinite(Number(d[k])) || d[k] < 0) throw new Error('Edge and fillet sizes must be 0 or more.');
  const edgeLimits = drawerEdgeLimits(d);
  if (d.frontEdge !== 'square' && d.frontEdgeSize > 0 && (d.frontEdgeSize < 0.2 || d.frontEdgeSize > edgeLimits.edge + 1e-9))
    throw new Error(`Front edge size must be 0 or from 0.2 to ${r2(edgeLimits.edge)} mm, so material remains at the face, back and label window.`);
  if (d.frontCornerRadius > edgeLimits.corner + 1e-9) throw new Error(`Front corner radius must be at most ${r2(edgeLimits.corner)} mm, so it stays clear of the label window.`);
  if(hasPrintedDrawerHandle(d)&&d.handleFillet>drawerHandleFilletLimit(d)) throw new Error(`Handle fillet must be at most ${r2(drawerHandleFilletLimit(d))} mm for this projection. Reduce the fillet or increase Projection.`);
  if (d.handle === 'purchased') validateDrawerKnobMount(d);
  if (d.antiTipGuides !== undefined && typeof d.antiTipGuides !== 'boolean') throw new Error('Choose whether to include anti-tip guides.');
  if (!Number.isFinite(d.guideProjection) || d.guideProjection <= 0 ||
      !Number.isFinite(d.guideGap) || d.guideGap < 0 ||
      !Number.isFinite(d.guideSetback) || d.guideSetback < 0 ||
      !Number.isFinite(d.guideLeadIn) || d.guideLeadIn <= 0)
    throw new Error('Anti-tip guide projection and lead-in must be greater than 0 mm; gap and setback must be 0 mm or more.');
  validateDrawerStops(d);
  if (d.handle === 'angled' && (!Number.isFinite(d.handleEdgeBlend) || d.handleEdgeBlend < 0 || d.handleEdgeBlend > drawerHandleBlendLimit(d))) {
    throw new Error(`Grip edge rounding must be from 0 to ${drawerHandleBlendLimit(d)} mm.`);
  }
  const p = d.printer || {};
  for (const k of ['width', 'depth', 'height']) if (!Number.isFinite(Number(p[k])) || Number(p[k]) <= 0) {
    throw new Error(`Printer build ${k}: enter a number above 0.`);
  }
  if (!Number.isFinite(Number(p.margin)) || p.margin < 0 || p.margin * 2 >= Math.min(p.width, p.depth)) {
    throw new Error('Printer margin must be non-negative and leave a usable build area.');
  }
  if (!['warn', 'split'].includes(p.mode)) throw new Error('Choose Warn me or Split them for parts too big for the printer.');
  if (d.jointEnabled || d.dowelEnabled) drawerJointLayout(d,drawerDimensions(d));
}
// One style drives the standard overlap, alignment and recess rules.
function drawerFrontStyle(d) {
  return !d.frontOverlap||!d.alignFront?'custom':!d.recessFront?'surface':d.recessFrame?'framed':'frameless';
}
function setDrawerFrontStyle(d,style) {
  d.frontOverlap=style!=='custom';d.alignFront=style!=='custom';
  d.recessFront=style==='framed'||style==='frameless';d.recessFrame=style==='framed';
}
function drawerFrameActive(d) {return d.frontOverlap&&d.alignFront&&d.recessFront&&d.recessFrame;}
const knobHeadRadius = d => (d.knobSinkDepth ? d.knobSinkDiameter : d.knobHoleDiameter)/2;
function knobLabelClearance(d) {
  return d.floor + 2*knobHeadRadius(d) + 0.4 + (drawerHasFront(d) ? 0 : (d.holderLipWidth || 1.2));
}
function validateDrawerKnobMount(d) {
  if (!['countersunk','counterbore'].includes(d.knobSeat)) throw new Error('Choose a purchased knob screw-head seat.');
  const {knobHoleDiameter: hole, knobSinkDiameter: sink, knobSinkDepth: depth} = d;
  if (![hole, sink, depth].every(Number.isFinite) || hole < 0.5 || sink < 0.5 || depth < 0) {
    throw new Error('Knob diameters must be at least 0.5 mm and countersink depth must be non-negative.');
  }
  const thickness = drawerHasFront(d) ? d.frontThickness : d.wall;
  if (depth && (sink <= hole || depth > thickness - 0.4)) {
    throw new Error(`Use a screw-head seat diameter larger than the hole and a depth of at most ${r2(thickness-0.4)} mm, or set depth to 0.`);
  }
  const front = drawerFrontSize(d), edge = drawerFrontEdge(d);
  const radius = knobHeadRadius(d);
  const maxRadius = Math.min(d.width/2-0.4, (d.height-0.4)/2, front.w/2-edge-0.4, (front.h-d.floor-edge-0.4)/2);
  if (radius > maxRadius) throw new Error('Reduce the knob hole or seat diameter to leave material around the opening.');
  if (d.labelMode === 'holder' && front.h-d.labelHeight < knobLabelClearance(d)-1e-6) {
    throw new Error('Reduce the holder height or screw-head diameter to make room below the label.');
  }
}
function drawerHandleBlendLimit(d) {
  const grip = d.handleGrip || Math.min(d.handleHeight, d.handleWidth / 5, d.handleDepth / 3);
  return Math.floor(100 * Math.min(grip / 3, d.handleHeight / 4, d.handleDepth / 6)) / 100;
}
// field helpers for the open drawer system; some values are set by other settings
function drawerFields(d) {
  const field = (label, path, type = 'num') => pIn(label, 'drawers.' + path, type,
    ((d.magnetCount && path==='drawerRearWall') || ((d.magnetCount || d.jointEnabled || d.dowelEnabled) && path==='housingRearWall')) ? 'readonly' :
    d.autoEdges && ['outsideRadius','insideRadius','frontEdgeSize','frontCornerRadius','handleFillet'].includes(path) ? 'readonly' :
    d.labelMode==='holder' && (path==='frontThickness' || (path==='holderBackThickness' && d.holderThicknessLinked) ||
      (d.holderSize==='toploader' && ['labelWidth','labelHeight'].includes(path))) ? 'readonly' : '');
  const select = (label, path, values) => pSel(label, 'drawers.' + path, values);
  return { field, select };
}
// the settings of a feature: shown while it is on, and folded away while it is off so that a size that prevents turning it on can be corrected
const whenOn = (on, name, fields) => on ? `<div class="under">${fields}</div>` : `<details data-pos="off-${name}"><summary>${name} settings</summary>${fields}</details>`;
const EDGE_STYLES = [['round','Rounded'],['chamfer','Chamfered']];
function housingSections() {
  const d = L.drawers, dims = drawerDimensions(d), { field, select } = drawerFields(d);
  const applyToploader = d.preset === 'toploader' && (!drawerToploaderLocked(d) || drawerCardPreview(d) !== 'toploader');
  const preset = `<div class="prow"><label>Drawer size</label><div class="pair"><select data-drawer-preset aria-label="Drawer size">${DRAWER_PRESETS.map(x => `<option value="${x[0]}" ${d.preset === x[0] ? 'selected' : ''}>${esc(x[1])}</option>`).join('')}</select>${applyToploader?'<button type="button" class="btn small" data-apply-toploader>Apply</button>':''}</div></div>`;
  const shelf = drawerShelf(d);
  const shelfFields = `${select('Shelf', 'shelf', SHELVES.map(s => [s.id, s.name]))}${d.shelf==='custom' ? `${field('Shelf inside width (mm)', 'shelfWidth')}${field('Shelf inside height (mm)', 'shelfHeight')}${field('Shelf inside depth (mm)', 'shelfDepth')}` : ''}
        ${shelf ? `${select('Handles on the shelf', 'shelfHandles', [['out','Stick out'],['in','Recessed']])}<div class="note" id="shelf-note">${esc(drawerShelfNote(d))}</div><div class="note">Measure your shelf before printing. Inside sizes can differ by a few millimetres.</div>` : ''}`;
  const corner = d.jointPocket==='corner', cornerLayout = corner && d.jointEnabled ? drawerCornerLayout(d, dims) : null;
  const sides = (key, options) => ['Left','Right','Bottom','Top'].map(side => select(side+' side', key+side, options)).join('');
  const stops = `${field('Depth that stays inside when open (mm)', 'stopRetainedDepth')}${field('Square pegs', 'stopPegSquare', 'bool')}${field('Peg flange', 'stopPegFlange', 'bool')}${field('Peg hole size (mm)', 'stopHoleDiameter')}${field('Peg fit adjustment (mm)', 'stopPegFit')}`;
  return [
    { key: 'layout', name: 'Size and layout', sum: `${shelf ? shelf.name+', ' : ''}${d.columns} across, ${d.rows} high, ${r2(dims.housingD)} mm deep`,
      body: `${preset}${shelfFields}${field('Columns', 'columns', 'int')}${field('Rows', 'rows', 'int')}${select('Orientation', 'orientation', [['vertical','Vertical'],['horizontal','Horizontal']])}
        ${shelf?readOnlyRow('Room left on the shelf', `${r2(shelf.width - dims.housingW)} mm beside${shelf.height ? `, ${r2(shelf.height - dims.outsideH)} mm above` : ''}`)+(shelf.height ? '' : readOnlyRow('Distance between shelves', `at least ${r2(drawerShelfOpening(d, shelf))} mm`))+readOnlyRow('Outside housing depth (mm)', r2(d.housingDepth))+readOnlyRow('Overall closed depth (mm)', r2(d.assemblyDepth)):d.depthDriver==='housing'?field('Outside housing depth (mm)', 'housingDepth')+readOnlyRow('Overall closed depth (mm)', r2(d.assemblyDepth)):field('Overall closed depth (mm)', 'assemblyDepth')+readOnlyRow('Outside housing depth (mm)', r2(d.housingDepth))}
        ${readOnlyRow('Outside size', `${r2(dims.housingW)} x ${r2(dims.housingD)} x ${r2(dims.outsideH)} mm`)}`,
      more: `${select('Housing type', 'housing', DRAWER_HOUSINGS)}${shelf?'':select('Set depth by', 'depthDriver', [['housing','Housing'],['assembly','Housing with closed drawers']])}` },
    { key: 'walls', name: 'Walls and fit', sum: `${r2(d.housingWall)} mm walls, ${r2(d.clearance)} mm around the drawers`,
      body: `${field('Housing wall thickness (mm)', 'housingWall')}${field('Space around the drawer (mm)', 'clearance')}${slotSel('Housing color', 'drawers.housingSlot')}
        ${!d.magnetCount && (d.jointEnabled || d.dowelEnabled)?field('Minimum housing rear wall (mm)', 'housingRearWallBase'):''}${field('Housing rear wall (mm)', 'housingRearWall')}
        <div class="note">Wall thickness applies to the sides, top, bottom and shared walls. Space around the drawer is the gap on each side and underneath the tray. Magnets and joints can make the rear wall thicker. Test fit before printing.</div>` },
    { key: 'stops', name: 'Stops and anti-tip guides', sum: `Guides ${d.antiTipGuides ? 'on' : 'off'}, stops ${d.stopEnabled ? 'on' : 'off'}`,
      body: `${field('Anti-tip guides', 'antiTipGuides', 'bool')}${whenOn(d.antiTipGuides, 'Guide', `${field('Projection (mm)', 'guideProjection')}${field('Rim gap (mm)', 'guideGap')}${field('Front setback (mm)', 'guideSetback')}${field('Lead-in length (mm)', 'guideLeadIn')}`)}
        ${field('Removable stop pegs', 'stopEnabled', 'bool')}
        ${whenOn(d.stopEnabled, 'Peg', stops+(d.stopEnabled?'<div class="btnrow"><button class="btn small" type="button" data-stop-coupon>Export peg test print (STL)</button></div>':''))}
        ${d.stopEnabled ? `
        <div class="note">Two ${r2(d.stopHoleDiameter+d.stopPegFit)} mm ${d.stopPegSquare?'square':'round'} pegs project 2 mm below the rear corners into blind housing tracks. Track width: ${r2(drawerStopLayout(d,dims).trackWidth)} mm. Housing walls must be at least 3 mm thick.</div>
        <div class="note">Stops do not prevent lifting the drawer. Test anti-tip capture separately. Install pegs from inside the empty drawer after insertion; remove both for withdrawal. ${d.stopPegFlange?'Print pegs head-down.':'Straight pins have no removal notch; verify access and removal with a physical print.'}</div>
        <div class="note">Test print holes: 1 notch = ${r2(d.stopHoleDiameter-0.1)} mm, 2 = ${r2(d.stopHoleDiameter)} mm, 3 = ${r2(d.stopHoleDiameter+0.1)} mm. Calibrate removable press fit before printing.</div>` : ''}
        <div class="note">Guides and drawer stops are independent. Print a test to check that the guides fit and a full drawer does not tip.</div>` },
    { key: 'joints', name: 'Joining housings', sum: [d.jointEnabled && 'Screws', d.dowelEnabled && 'Dowels', (d.gridfinityTop || d.gridfinityBottom) && 'Gridfinity'].filter(Boolean).join(', ') || 'Off',
      body: `${field('Enable screw joints', 'jointEnabled', 'bool')}${whenOn(d.jointEnabled, 'Screw joint', `${sides('joint', [['none','None'],['insert','Heat-set inserts'],['slot','Screw pockets']])}
        ${field('Insert outside diameter (mm)','jointInsertDiameter')}${field('Insert length (mm)','jointInsertLength')}${field('Insert pilot diameter (mm)','jointPilotDiameter')}${field('Extra pilot depth (mm)','jointPilotExtra')}
        ${field('Screw clearance diameter (mm)','jointScrewClearance')}${field('Screw head clearance diameter (mm)','jointHeadDiameter')}${field('Material beneath screw head (mm)','jointGrip')}${d.jointEnabled||!d.dowelEnabled?field('Minimum surrounding material (mm)','jointSkin'):''}
        ${select('Pocket style','jointPocket',[['corner','Large corner pockets'],['narrow','Narrow pockets']])}${corner?`${field('Largest pocket size (mm)','jointCornerSize')}${cornerLayout?readOnlyRow('Pocket size (mm)', r2(cornerLayout.size)):''}`:`${field('Tool pocket length (mm)','jointPocketLength')}${field('Tool pocket width (mm)','jointPocketWidth')}${select('Pocket edge shape','jointBlend',[['off','Off'],...EDGE_STYLES])}${field('Horizontal corner offset (mm)','jointOffsetX')}${field('Vertical corner offset (mm)','jointOffsetZ')}`}`)}
        ${d.jointEnabled ? `        <div class="note">Screw length: ${r2(d.jointGrip+3)}–${r2(d.jointGrip+d.jointInsertLength+d.jointPilotExtra)} mm, measured under the head, for touching housings. Allow at least 3 mm engagement and avoid bottoming in the pilot. Verify with your hardware.</div>
        <div class="note">Two joints per enabled side. ${corner?'Each back corner with a screw has one large pocket. Turn the screws with a short hex key or a right-angle driver. Pockets shrink, and the rear magnets move up, when they need room. The back prints face down, so the pocket ceilings may need supports.':'Rear-open pockets require a compact right-angle driver. Offsets may increase automatically to avoid magnets and other joints.'} Use matching settings for identical housings; test-print the insert and tool pocket before production.</div>` : ''}
        ${field('Enable dowels','dowelEnabled','bool')}${whenOn(d.dowelEnabled, 'Dowel', `${sides('dowel', [['none','None'],['press','Press fit'],['slip','Slip fit']])}
        ${field('Pin diameter (mm)','dowelDiameter')}${field('Pin length (mm)','dowelLength')}${field('Press fit undersize (mm)','dowelPressUndersize')}${field('Slip fit oversize (mm)','dowelSlipOversize')}${field('Extra slip depth (mm)','dowelSlipExtra')}${d.dowelEnabled&&!d.jointEnabled?field('Minimum surrounding material (mm)','jointSkin'):''}${field('Horizontal corner offset (mm)','dowelOffsetX')}${field('Vertical corner offset (mm)','dowelOffsetZ')}`)}
        ${d.dowelEnabled ? `        <div class="note">Two pins per enabled side. Press and slip holes are ${r2(drawerDowelDiameter(d,'press'))} and ${r2(drawerDowelDiameter(d,'slip'))} mm. Opposite sides must use complementary fits. Dowels align housings but do not provide positive retention. Test-print and adjust fits for your printer and pins.</div>` : ''}
        ${field('Gridfinity top sockets', 'gridfinityTop', 'bool')}${field('Gridfinity bottom feet', 'gridfinityBottom', 'bool')}
        <div class="note">Gridfinity cells are centered on each housing; only complete 42 mm cells are added.</div>` },
    { key: 'printer', name: 'Printer and splitting', sum: `${r2(d.printer.width)} x ${r2(d.printer.depth)} x ${r2(d.printer.height)} mm printer`,
      body: `${field('Build width (mm)', 'printer.width')}${field('Build depth (mm)', 'printer.depth')}${field('Build height (mm)', 'printer.height')}${field('Plate margin (mm)', 'printer.margin')}${select('Parts too big for the printer', 'printer.mode', DRAWER_PRINT_MODES)}
        <p class="note" id="drawerassembly" data-keep></p><div class="note">Parts are measured in the shown print orientation against all three build-volume axes.</div>` }];
}
function drawerSections() {
  const d = L.drawers, dims = drawerDimensions(d), { field, select } = drawerFields(d), projectLabels = PROJECT ? designList('label') : [];
  const labelSelects = Array.from({ length: d.columns * d.rows }, (_, i) => {
    const current = d.labels[i], opts = [['', 'None'], ...projectLabels.map(t => [t.pid, t.name])];
    if (current && current.label) opts.push(['__copy', current.labelName || 'Saved copy']);
    else if (current && !projectLabels.some(t => t.pid === current.labelId)) opts.push([current.labelId, 'Missing label']);
    const selected = !current ? '' : current.label ? '__copy' : current.labelId;
    const position=`${Math.floor(i/d.columns)+1}-${i%d.columns+1}`;
    return `<div class="prow"><label>Drawer ${position}</label><div class="pair"><select data-drawer-label="${i}" aria-label="Label for drawer ${position}">${opts.map(([v, n]) => `<option value="${esc(v)}" ${selected === v ? 'selected' : ''}>${esc(n)}</option>`).join('')}</select><button class="btn small" type="button" data-drawer-focus="${i}" title="View this drawer's label in its slot">View</button></div></div>`;
  }).join('');
  const position = drawerFrontStyle(d), positions = [['surface','Surface'],['frameless','Recessed']];
  const frontPosition = `<div class="prow" title="Choices: ${positions.map(x=>x[1]).join(', ')}"><label>Front style</label><div class="pair"><select data-p="drawers.frontPosition" data-t="str" aria-label="Front style">${positions.some(([v]) => v === position) ? '' : '<option value="" selected disabled>Saved front style</option>'}${positions.map(([v,n])=>`<option value="${v}" ${v===position?'selected':''}>${n}</option>`).join('')}</select></div></div>`;
  const frontEdges = [['square','Square'], ...EDGE_STYLES];
  const handleOptions = DRAWER_HANDLES.flatMap(([id,name]) => RETIRED_DRAWER_HANDLES.has(id)
    ? (id === d.handle ? [[id, name+' (saved)', true]] : [])
    : [[id,name]]);
  const printed = hasPrintedDrawerHandle(d), patterns = Object.entries(PATTERNS).map(([k,v])=>[k,v.name]);
  const cut = d.perforation.floor !== 'solid' || d.perforation.sides !== 'solid', holder = d.labelMode==='holder';
  return [
    { key: 'fit', name: 'Card fit', sum: `Holds ${r2(d.objectWidth)} x ${r2(d.objectHeight)} mm`,
      body: `${field('Card or toploader width (mm)', 'objectWidth')}${field('Card or toploader height (mm)', 'objectHeight')}${field('Space beside the card, each side (mm)', 'objectClearance')}${field('Space above the card (mm)', 'aboveCardClearance')}${field(`Automatic wall height (${r2(d.wallHeightRatio*100)}%)`, 'autoWallHeight', 'bool')}
        ${d.autoWallHeight?readOnlyRow('Interior wall height (mm)', r2(d.height)):field('Interior wall height (mm)', 'height')}${readOnlyRow('Interior width (mm)', r2(d.width))}${readOnlyRow('Interior depth (mm)', r2(d.depth))}
        <div class="note">The sleeved-card preset uses 67 × 93 mm. Toploader and Custom use a minimum of 76 × 100 mm. Housing determines front-to-back depth.${d.clearanceSizing?'':' This older design retains its original front sizing until the space above the card is edited.'}</div>
        <div class="note">Tray outside: ${r2(dims.trayW)} x ${r2(dims.trayD-(d.frontOverlap||d.frontExtraWidth>0||d.frontExtraHeight>0?d.wall:0))} x ${r2(dims.trayH)} mm, excluding the front and handle.</div>` },
    { key: 'front', name: 'Front', sum: `${optName(positions, position) || 'Saved style'}, ${optName(frontEdges, d.frontEdge).toLowerCase()} edges`,
      body: `${frontPosition}${position!=='custom'?field('Front edge gap (mm)', 'frontGap'):''}
        ${drawerHasFront(d)?select('Front edges', 'frontEdge', frontEdges)+(d.frontEdge!=='square'?field('Front edge size (mm)', 'frontEdgeSize'):'')+field('Front corner radius (mm)', 'frontCornerRadius'):''}
        ${field('Front plate thickness (mm)', 'frontThickness')}` },
    { key: 'handle', name: 'Handle', sum: `${optName(handleOptions, d.handle)}${printed ? `, ${r2(d.handleWidth)} mm wide` : ''}`,
      body: `${pSel('Style', 'drawers.handle', handleOptions)}
        ${d.handle==='purchased' ? `${field('Screw hole diameter (mm)', 'knobHoleDiameter')}${select('Screw-head seat', 'knobSeat', [['countersunk','Countersunk'],['counterbore','Counterbore']])}${field('Seat diameter (mm)', 'knobSinkDiameter')}${field('Seat depth (mm, 0 = off)', 'knobSinkDepth')}
          <div class="note">The screw-head seat starts at the inside floor, below the label.</div>` : printed ? `${slotSel('Handle color', 'drawers.handleSlot')}${field('Width (mm)', 'handleWidth')}${field('Height (mm)', 'handleHeight')}${field('Projection (mm)', 'handleDepth')}
          <div class="note">A handle extending below the drawer is trimmed flat at its bottom. The fillet blends the handle into the flat part of the front.</div>` : '<div class="note">Choose Purchased knob for a screw mount below the label.</div>'}`,
      more: printed ? `${field('Horizontal offset (mm)', 'handleX')}${field('Align to bottom', 'handleAlignBottom', 'bool')}${d.handleAlignBottom?'':field('Vertical offset (mm)', 'handleZ')}
        ${d.handle==='loop'?field('Curve shape (0-0.5)', 'handleCurve'):''}${['loop','square','angled'].includes(d.handle)?field('Grip width (mm, 0 = auto)', 'handleGrip'):''}${d.handle==='angled'?field(`Grip edge rounding (mm, 0 to ${drawerHandleBlendLimit(d)})`, 'handleEdgeBlend'):''}${field('Fillet to front (mm)', 'handleFillet')}` : '' },
    { key: 'holder', name: 'Label holder', sum: `${optName(DRAWER_LABEL_MODES, d.labelMode)}, ${r2(d.labelWidth)} x ${r2(d.labelHeight)} mm`,
      body: `${labelSelects}${select('Attachment', 'labelMode', DRAWER_LABEL_MODES)}${holder?select('Holder size', 'holderSize', [['custom','Custom'],['toploader','Toploader']]):''}${field('Holder width (mm)', 'labelWidth')}${field('Holder height (mm)', 'labelHeight')}
        ${select('Label sizing', 'labelFit', DRAWER_FIT_MODES)}${field('Resize labels and dividers to fit', 'autoFit', 'bool')}
        <div class="btnrow"><button class="btn small" data-act="fitProjectLabel">Size project label to holder</button><button class="btn small" data-act="fitProjectDivider">Size project divider to drawer</button></div>
        <div class="note">Choose a label for each drawer and use View to inspect it in its slot. Fitting uses the base dimensions without counting raised symbols and text. Check fit before printing.</div>`,
      more: `${holder?`${field('Lip width (mm, 0 = auto)', 'holderLipWidth')}${field('Link front and back thickness', 'holderThicknessLinked', 'bool')}${field('Front lip thickness (mm)', 'holderLipThickness')}${field('Back thickness (mm)', 'holderBackThickness')}${field('Label slot gap (mm)', 'holderSlotGap')}`:''}
        ${field('Label horizontal clearance per side (mm)', 'labelClearX')}${field('Label vertical clearance per side (mm)', 'labelClearY')}${field('Label depth clearance (mm)', 'labelClearDepth')}` },
    { key: 'walls', name: 'Walls and corners', sum: `${r2(d.wall)} mm walls, ${r2(d.floor)} mm floor`,
      body: `${field('Wall thickness (mm)', 'wall')}${field('Floor thickness (mm)', 'floor')}${slotSel('Drawer color', 'drawers.drawerSlot')}${field('Automatic edge sizes', 'autoEdges', 'bool')}${select('Outside corners', 'outsideCorner', EDGE_STYLES)}${field('Outside size (mm)', 'outsideRadius')}${select('Inside corners', 'insideCorner', EDGE_STYLES)}${field('Inside size (mm)', 'insideRadius')}${select('Inside top rim', 'insideRim', EDGE_STYLES)}
        <div class="note">Inside size controls both the vertical corners and the top rim. A size of 0 leaves square edges.</div>` },
    { key: 'pattern', name: 'Cut-out pattern', sum: `${optName(patterns, d.perforation.floor)} floor, ${optName(patterns, d.perforation.sides).toLowerCase()} sides`,
      body: `${select('Floor pattern', 'perforation.floor', patterns)}${select('Side pattern', 'perforation.sides', patterns)}${cut ? `${field('Hole width (mm)', 'perforation.w')}${field('Hole height (mm)', 'perforation.h')}${field('Border (mm)', 'perforation.border')}
        <div class="note">Patterns cut through the floor and both long sides. Sizes and spacing are shared; a solid border remains around each pattern.</div>` : ''}`,
      more: cut ? `${field('Column spacing (mm)', 'perforation.cx')}${field('Row spacing (mm)', 'perforation.cy')}${field('Stagger rows', 'perforation.stagger', 'bool')}` : '' },
    { key: 'slots', name: 'Divider slots', sum: d.slotCount ? `${d.slotCount} slots, ${d.slotMode==='even' ? 'evenly spaced' : 'individual positions'}` : 'Off',
      body: `${field('Quantity', 'slotCount', 'int')}${whenOn(d.slotCount, 'Slot', `${select('Positions', 'slotMode', [['even','Evenly spaced'],['individual','Individual positions']])}${d.slotMode==='even'?readOnlyRow('Equal gap (mm)', r2(drawerSlotGap(d)))+readOnlyRow('Spacing between centers (mm)', d.slotCount>1?r2(drawerSlotGap(d)+d.slotWidth):'N/A'):drawerSlotPositions(d).map((_,i)=>field(`Slot ${i+1} position (mm)`,`slotPositions.${i}`)).join('')}${field('Width (mm)', 'slotWidth')}${field('Depth into wall (mm)', 'slotDepth')}${field('Height (mm)', 'slotHeight')}`)}
        ${select('Divider height', 'dividerHeightMode', [['automatic', 'Automatic'], ['manual', 'Manual']])}${d.dividerHeightMode === 'manual' ? field('Divider height above drawer (mm)', 'dividerExposedHeight') : '<div class="note">Automatic height fits 3 mm below the inside ceiling when sized to the drawer.</div>'}${d.slotCount?field('Divider bottom offset (mm)', 'dividerBottomOffset'):''}
        <div class="note">Matching grooves open at the top of both side walls. Position is measured from the inside front wall; equal gaps include both ends.</div>` },
    { key: 'magnets', name: 'Rear magnets', sum: d.magnetCount ? `${d.magnetCount} pair${d.magnetCount===1?'':'s'}, ${r2(d.magnetDiameter)} x ${r2(d.magnetThickness)} mm` : 'Off',
      body: `${field('Pairs per drawer', 'magnetCount', 'int')}${whenOn(d.magnetCount, 'Magnet', `${field('Diameter (mm)', 'magnetDiameter')}${field('Thickness (mm)', 'magnetThickness')}${d.magnetCount?'':field('Clearance per side (mm)', 'magnetTolerance')+field('Wall over the magnet (mm)', 'magnetSkin')}`)}${field('Drawer rear wall (mm)', 'drawerRearWall')}
        <div class="note">With magnets enabled, drawer rear wall thickness is determined by magnet thickness, clearance and the wall over the magnet. Housing joints may make the housing rear thicker; its magnets remain next to the inner face. Without magnets, the housing rear wall automatically fits the joints but never becomes thinner than the selected minimum. Pause each print before its cavity roof and insert magnets with matching polarity. Preview magnets are not exported. Verify pause layers and fit in the slicer.</div>`,
      more: d.magnetCount ? `${field('Clearance per side (mm)', 'magnetTolerance')}${field('Wall over the magnet (mm)', 'magnetSkin')}` : '' }];
}
// the example card in the preview; shown in Preview options
function cardPreviewFields() {
  if (!PROJECT || VIEW_DOC?.kind !== 'drawers') return '';
  const doc = projectDesign('drawers'), d = doc.drawers, kind = drawerCardPreview(d);
  const field = (label, path) => pIn(label, 'drawers.' + path, 'num', '', doc), select = (label, path, values) => pSel(label, 'drawers.' + path, values, 'str', '', doc);
  return `<details open data-tree-key="preview:cards"><summary>Card preview</summary>${select('Preview type', 'cardPreviewType', DRAWER_CARD_PREVIEWS)}${select('Card shown', 'cardImage', [...(previewCardId(d.cardImage) ? [[d.cardImage, d.cardImageName || 'Chosen card']] : []), ...DRAWER_CARD_BACKS, ...(host.chooseCard ? [['choose', 'Choose a card...']] : [])])}${field('Card opacity (%)','cardOpacity')}
    ${kind!=='card'?field('Sleeve opacity (%)','sleeveOpacity'):''}${kind==='toploader'?field('Toploader opacity (%)','toploaderOpacity'):''}
    ${kind!=='card'?`<div class="prow"><label>Sleeve color</label><input type="color" aria-label="Sleeve color" data-p="drawers.sleeveColor" data-t="str" value="${esc(d.sleeveColor)}"></div>`:''}</details>`;
}
// Vault sends back the card chosen from its card search
function setPreviewCard(id, name) {
  const image = 'card:' + id;
  if (!previewCardId(image)) return;
  if (!CARD_TEXTURES.get(image)) CARD_TEXTURES.delete(image);
  updateDrawerDesign(doc => { doc.drawers.cardImage = image; doc.drawers.cardImageName = String(name || 'Chosen card').slice(0, 200); }, []);
  renderPartToggles();
}
function drawerDimensions(d) {
  const trayW = d.width + 2 * d.wall, trayD = d.depth + d.wall + d.drawerRearWall, trayH = d.height + d.floor;
  const front = d.frontOverlap || d.frontExtraWidth > 0 || d.frontExtraHeight > 0;
  const frontShift=front?d.wall-(d.frontOverlap?0:Math.min(0.5,d.wall/2)):0;
  const frontExtension = d.frontOverlap ? d.housingWall+2*d.clearance : d.frontExtraWidth;
  const w = trayW + frontExtension, dep = trayD-frontShift + (front ? d.frontThickness : 0), h = trayH + d.frontExtraHeight;
  const ow = d.frontOverlap ? trayW+2*d.clearance : w+2*d.clearance;
  const oh = d.frontOverlap ? h+d.clearance-d.housingWall/2 : h+2*d.clearance;
  const od = d.magnetCount && d.frontOverlap ? trayD-frontShift+d.clearance+(d.alignFront&&d.recessFront?d.frontThickness:0) : dep + 2 * d.clearance;
  const housingWall = d.housingWall;
  const top = d.gridfinityTop ? 5.45 : 0, bottom = d.gridfinityBottom ? 4.75 : 0;
  if (d.housing === 'modular') {
    const moduleW=ow+2*housingWall,moduleH=oh+2*housingWall,moduleD=od+d.housingRearWall,gap=0;
    const moduleStep=moduleH+gap+(top && bottom ? top+0.1 : top+bottom);
    return { trayW,trayD,trayH,frontShift,drawerW:w,drawerD:dep,drawerH:h,frontExtension,openW:ow,openH:oh,housingWall,moduleW,moduleH,moduleD,
      housingW:d.columns*moduleW+(d.columns-1)*gap,
      housingD:moduleD,
      moduleStep, housingH:(d.rows-1)*moduleStep+moduleH, outsideH:(d.rows-1)*moduleStep+moduleH+top+bottom };
  }
  return {
    trayW, trayD, trayH, frontShift, drawerW: w, drawerD: dep, drawerH: h, frontExtension, openW:ow, openH:oh, housingWall,
    moduleW:ow+2*housingWall,moduleD:od+d.housingRearWall,moduleH:oh+2*housingWall,
    housingW: d.columns * ow + (d.columns + 1) * housingWall,
    housingD: od + d.housingRearWall,
    housingH: d.rows * oh + (d.rows + 1) * housingWall,
    outsideH: d.rows * oh + (d.rows + 1) * housingWall + top + bottom,
  };
}
function applyDrawerObjectSizing(d) {
  if(!d.objectSizing) return;
  const width=d.preset==='sleeved'?d.objectWidth:Math.max(76,d.objectWidth);
  const height=d.preset==='sleeved'?d.objectHeight:Math.max(100,d.objectHeight);
  const orientedWidth=d.orientation==='horizontal'?height:width, orientedHeight=d.orientation==='horizontal'?width:height;
  d.width=orientedWidth+2*d.objectClearance;
  if(d.autoWallHeight) d.height=orientedHeight*d.wallHeightRatio;
  const housingWall=d.housingWall;
  const inset=d.frontOverlap&&d.alignFront&&d.recessFront&&d.recessFrame?d.frameWidth:0;
  const alignedExtra=d.frontOverlap&&d.alignFront?housingWall/2-housingWall+d.frontGap+inset:0;
  const extra=d.clearanceSizing
    ? orientedHeight+d.aboveCardClearance-d.height+(d.frontOverlap?housingWall/2:-d.clearance)
    : orientedHeight-d.height-d.floor+alignedExtra;
  const minimum=d.frontOverlap?d.frontThickness+d.clearance:0;
  if(d.clearanceSizing && extra<minimum-1e-8) throw new Error('Reduce the wall height or increase the space above the card so the housing can fit the drawer.');
  d.frontExtraHeight=Math.max(minimum,extra);
}
// The divider's bottom edge above the drawer floor: the drawer clearance up to the bottom of the grooves.
function drawerDividerOffsetLimits(d) { return [Number(d.clearance), Math.max(Number(d.clearance), d.height-d.slotHeight)]; }
function drawerDividerOffset(d) { return d.slotCount ? d.dividerBottomOffset : d.clearance; }
function drawerDividerHeight(d) {
  const bottom = drawerDividerOffset(d);
  if (d.dividerHeightMode === 'automatic') return drawerDimensions(d).openH - d.clearance - d.floor - bottom - 3;
  return d.height - bottom + d.dividerExposedHeight - (d.dividerEdgeFit ? 0 : d.clearance);
}
// Keeps the offset inside its limits after another setting moved them; returns true when it changed.
function clampDrawerDividerOffset(d) {
  const [low,high]=drawerDividerOffsetLimits(d), value=d.slotCount?clamp(d.dividerBottomOffset,low,high):low;
  const changed=Math.abs(value-d.dividerBottomOffset)>1e-9; d.dividerBottomOffset=value; return changed;
}
// ---------- edge blends: front edges and corners, handle fillets, automatic sizes ----------
// The size of every drawer front (all fronts are the same).
function drawerFrontSize(d) {
  const dims=drawerDimensions(d);
  if(!(d.frontOverlap&&d.alignFront)) return {w:dims.drawerW,h:dims.drawerH};
  const single=d.housing!=='modular';
  const fb=drawerFrontBounds(single?dims.housingW:dims.moduleW,single?dims.housingH:dims.moduleH,dims.housingWall,single?d.columns:1,single?d.rows:1,0,0,d);
  return {w:fb.x1-fb.x0,h:fb.z1-fb.z0};
}
function drawerHolderWidthLimit(d, frontWidth = drawerFrontSize(d).w) {
  if (!drawerHasFront(d)) return frontWidth-2*d.wall-2;
  const edge = d.autoEdges ? 0 : Math.max(drawerFrontEdge(d), d.frontCornerRadius);
  const border = Math.max(0.4, edge+0.2);
  return Math.floor((frontWidth-2*border+1e-6)*100)/100;
}
function drawerHolderBottomMargin(d) {
  if (d.handle === 'purchased') return knobLabelClearance(d);
  if (!hasPrintedDrawerHandle(d)) return 0.4;
  const dims = drawerDimensions(d);
  return Math.max(0.4,dims.drawerH/2+drawerHandleOffset(d,dims)+d.handleHeight/2+1);
}
const drawerToploaderLocked = d => d?.labelMode === 'holder' && d.holderSize === 'toploader';
function drawerToploaderLabelSize(d) {
  const {w,h,d:thickness} = DRAWER_CARD_SIZES.toploader;
  return d.orientation === 'horizontal' ? {w:h,h:w,t:thickness} : {w,h,t:thickness};
}
function fitToploaderHolder(d) {
  const {w,h,t:thickness} = drawerToploaderLabelSize(d);
  d.labelWidth = w + 2*d.labelClearX;
  d.labelHeight = h + 2*d.labelClearY;
  if (drawerHasFront(d)) {
    d.holderSlotGap = Math.max(d.holderSlotGap,thickness+d.labelClearDepth+0.21);
    d.frontThickness = d.holderSlotGap+d.holderBackThickness+d.holderLipThickness;
  }
  const front = drawerFrontSize(d);
  const extra = d.labelHeight + drawerHolderBottomMargin(d) - front.h;
  if (extra > 1e-6) {
    if (d.objectSizing && d.clearanceSizing) {
      d.aboveCardClearance += Math.ceil(extra*100)/100;
      applyDrawerObjectSizing(d);
    } else d.frontExtraHeight += Math.ceil(extra*100)/100;
  }
  if (d.labelWidth > drawerHolderWidthLimit(d)+1e-6 || d.labelHeight+drawerHolderBottomMargin(d) > drawerFrontSize(d).h+1e-6) {
    throw new Error('The Toploader holder needs a larger front face or smaller edges.');
  }
}
// Keep front-mounted parts inside the actual front after its fit or dimensions change.
function fitDrawerFrontAttachments(d) {
  const dims=drawerDimensions(d), front=drawerFrontSize(d), centerZ=dims.drawerH/2;
  if(hasPrintedDrawerHandle(d)&&d.handleHeight<=front.h)
    d.handleZ=clamp(d.handleZ,-centerZ+d.handleHeight/2,front.h-centerZ-d.handleHeight/2);
  if(d.labelMode==='holder') {
    if (d.holderSize === 'toploader') return;
    const handleTop=!hasPrintedDrawerHandle(d)?0:centerZ+drawerHandleOffset(d,dims)+d.handleHeight/2;
    d.labelWidth=Math.min(d.labelWidth,drawerHolderWidthLimit(d,front.w));
    d.labelHeight=Math.min(d.labelHeight,front.h-2*d.wall,front.h-handleTop-1);
    if (d.handle === 'purchased') d.labelHeight = Math.floor(100*Math.min(d.labelHeight, front.h-knobLabelClearance(d)))/100;
  }
}
const drawerHasFront = d => d.frontOverlap || d.frontExtraWidth > 0 || d.frontExtraHeight > 0;
const drawerFrontEdge = d => d.frontEdge === 'square' ? 0 : Number(d.frontEdgeSize);
// The thickness of the handle where it meets the front, used for the automatic fillet.
function drawerGripThickness(d) {
  const w=d.handleWidth,h=d.handleHeight,p=d.handleDepth;
  if(d.handle==='loop') return d.handleGrip||2*Math.min(h/2,w/6,p/3);
  if(d.handle==='square'||d.handle==='angled') return d.handleGrip||Math.min(h,w/5,p/3);
  if(d.handle==='knob') return Math.min(w,h)/2;
  if(d.handle==='recessed') return Math.max(1.2,h*.2);
  if(d.handle==='bar') return Math.min(h,p);
  return 0;
}
// Largest front edge size and corner radius: material must remain between the shaped face and back edges, at the
// label slot opening in the top edge (front lip and holder back), and beside the label window.
function drawerEdgeLimits(d) {
  if(!drawerHasFront(d)) return {edge:0,corner:0};
  const {w,h}=drawerFrontSize(d), holder=d.labelMode==='holder', side=(w-d.labelWidth)/2;
  const edge=Math.min((d.frontThickness-0.4)/2,w/2,h,...(holder?[side-0.2,d.holderLipThickness-0.4,d.holderBackThickness-0.4]:[]));
  const corner=Math.min(w/2,h,...(holder?[side-0.2]:[]));
  return {edge:Math.max(0,edge),corner:Math.max(0,corner)};
}
// Automatic edge sizes: tray edges 25% of the wall, front edges and corners 25% of the front thickness, and the handle
// fillet half the grip thickness (at most 2 mm), each reduced to stay within its limits.
function drawerHandleFilletLimit(d) {return Math.max(0,Math.min(5,d.handleDepth-0.1));}
function applyDrawerAutoEdges(d) {
  if(!d.autoEdges) return;
  const down=v=>Math.max(0,Math.floor(v*100+1e-6)/100);
  let tray=Math.min(0.25*d.wall,(d.wall-0.4)/2,d.height-0.01,Math.min(d.width,d.depth)/2-0.01);
  if(d.slotCount) tray=Math.min(tray,d.slotDepth-0.01,d.slotHeight-0.01);
  if(d.perforation&&(d.perforation.floor!=='solid'||d.perforation.sides!=='solid')) tray=Math.min(tray,d.perforation.border);
  d.outsideRadius=d.insideRadius=down(tray);
  const limits=drawerEdgeLimits(d), edge=d.frontEdge==='square'?0:Math.min(0.25*d.frontThickness,limits.edge);
  d.frontEdgeSize=edge>=0.2?down(edge):0;
  d.frontCornerRadius=down(Math.min(d.frontEdgeSize,limits.corner));
  d.handleFillet=!hasPrintedDrawerHandle(d)?0:down(Math.min(2,0.5*drawerGripThickness(d),drawerHandleFilletLimit(d)));
}
// A front outline with rounded top corners, inset by k on the top and sides; the bottom edge stays put.
function drawerFrontRing(s,k,left=k,right=k) {
  const x0=s.x0+left,x1=s.x1-right,z0=s.z0,z1=s.z1-k,r=Math.max(0,Math.min(s.corner-k,(x1-x0)/2,z1-z0)), pts=[[x0,z0],[x1,z0]];
  for(let i=0;i<=8;i++){const a=Math.PI/2*i/8;pts.push([x1-r+r*Math.cos(a),z1-r+r*Math.sin(a)]);}
  for(let i=0;i<=8;i++){const a=Math.PI/2+Math.PI/2*i/8;pts.push([x0+r+r*Math.cos(a),z1-r+r*Math.sin(a)]);}
  return pts;
}
// The front's envelope: its outline through its thickness, with the top and side edges blended at the face and the
// back. Limit the back side blends to the front overhang so they meet the tray without cutting a groove.
function drawerFrontEnvelope(M,s) {
  const rings=[], e=s.edge, steps=e>0?8:0;
  const at=u=>s.style==='chamfer'?[e*(1-u),e*u]:[e*(1-Math.sin(Math.PI/2*u)),e*(1-Math.cos(Math.PI/2*u))];
  for(let i=0;i<=steps;i++){const [k,dy]=steps?at(i/steps):[0,0];rings.push([s.yf+dy,k]);}
  for(let i=steps;i>=0;i--){
    const [k,dy]=steps?at(i/steps):[0,0], fraction=e?k/e:0;
    rings.push([s.yb-dy,k,fraction*Math.min(e,s.overhangLeft),fraction*Math.min(e,s.overhangRight)]);
  }
  const pts=[];for(const [y,k,left,right] of rings) for(const [x,z] of drawerFrontRing(s,k,left,right)) pts.push([x,y,z]);
  return M.hull(pts);
}
const drawerMeshToSolid = (e,m) => new e.Manifold(new e.Mesh({numProp:3,vertProperties:m.pos,triVerts:m.idx}));
function drawerSolidToMesh(m,solid) {
  const started=GEOMETRY_DIAGNOSTICS ? performance.now() : 0;
  const r=solid.getMesh();
  if(GEOMETRY_DIAGNOSTICS) geometryDiagnosticDuration('manifoldEvaluationAndExtraction',started);
  m.pos=new Float32Array(r.vertProperties); m.idx=new Uint32Array(r.triVerts);
}
async function blendDrawerHousingEdges(model, d, dims, edge) {
  const radius = Math.min(edge, d.housingWall/2, d.housingRearWall/2,
    drawerFrameActive(d) ? d.frameWidth : Infinity);
  if (radius <= 0) return;
  const engine = await drawerManifold(), M = engine.Manifold;
  const directions = [[0,0,-1], [0,0,1]];
  const steps = d.frontEdge === 'round' ? 8 : 2;
  for (let i=1; i<steps; i++) {
    const pitch = Math.PI*i/steps;
    for (let j=0; j<2*steps; j++) {
      const yaw = Math.PI*j/steps;
      directions.push([Math.sin(pitch)*Math.cos(yaw), Math.sin(pitch)*Math.sin(yaw), Math.cos(pitch)]);
    }
  }
  for (const mesh of model.meshes.filter(mesh => mesh.role === 'housing')) {
    const b = meshBounds([mesh]), points = [];
    for (const x of [b.x0+radius,b.x1-radius])
      for (const y of [b.y0+radius,b.y1-radius])
        for (const z of [b.z0+radius,b.z1-radius])
          for (const [dx,dy,dz] of directions) points.push([x+dx*radius,y+dy*radius,z+dz*radius]);
    const solid = drawerMeshToSolid(engine, mesh), envelope = M.hull(points);
    const fillers = [];
    let blended, joined;
    try {
      blended = solid.intersect(envelope);
      if (blended.status() !== 'NoError' || blended.isEmpty()) throw new Error('Could not blend the outside edges of ' + mesh.name + '.');
      const recessed = d.frontOverlap && d.alignFront && d.recessFront;
      const insideRadius = Math.min(radius, dims.openH - dims.trayH - d.clearance,
        recessed && !d.recessFrame ? d.frontCornerRadius + d.frontGap : Infinity);
      if (insideRadius > 1e-4) {
        const framed = drawerFrameActive(d), start = framed ? d.frontThickness : b.y0;
        const length = b.y1 - d.housingRearWall - start;
        const [cols, rows] = d.housing === 'single' ? [d.columns,d.rows] : [1,1];
        const overlap = Math.min(0.05, radius/2);
        if (length > 0) for (let col=0; col<cols; col++) for (let row=0; row<rows; row++) {
          const left = b.x0+d.housingWall+col*(dims.openW+d.housingWall);
          const top = b.z0+d.housingWall+row*(dims.openH+d.housingWall)+dims.openH;
          for (const [x, side] of [[left,1],[left+dims.openW,-1]]) {
            const arcSteps = d.frontEdge === 'round' ? 8 : 1;
            const profile = Array.from({length:arcSteps+1}, (_, i) => {
              const angle = Math.PI*i/(2*arcSteps), r = insideRadius;
              return [x+side*r*(1-Math.cos(angle)), top-r*(1-Math.sin(angle))];
            });
            profile.push([x+side*insideRadius,top+overlap], [x-side*overlap,top+overlap], [x-side*overlap,top-insideRadius]);
            if (side < 0) profile.reverse();
            const section = new engine.CrossSection([profile]);
            let prism, rotated;
            try {
              prism = section.extrude(length);
              rotated = prism.rotate([90,0,0]);
              fillers.push(rotated.translate([0,start+length,0]));
            } finally {
              if (rotated) rotated.delete();
              if (prism) prism.delete();
              section.delete();
            }
          }
        }
      }
      if (fillers.length) {
        joined = M.union([blended,...fillers]);
        if (joined.status() !== 'NoError' || joined.isEmpty()) throw new Error('Could not blend the inside corners of ' + mesh.name + '.');
      }
      drawerSolidToMesh(mesh, joined || blended);
    } finally {
      if (joined) joined.delete();
      fillers.forEach(filler => filler.delete());
      if (blended) blended.delete();
      envelope.delete();
      solid.delete();
    }
  }
}
const drawerNeedsHousingShaping = (d, live) =>
  d.frontOverlap && d.alignFront && d.recessFront && d.recessFrame && live[0].corner > 0;
// Shapes the front edges and corners, adds the handle fillets, and rounds the housing recess corners to match.
async function drawerShapeEdgesLocal(model,d,dims,shapes) {
  const fillet=!hasPrintedDrawerHandle(d)?0:Number(d.handleFillet), live=shapes.filter(Boolean);
  if(!live.length || (!live[0].edge && !live[0].corner && !fillet)) return;
  const e=await drawerManifold(), M=e.Manifold, temp=[], keep=x=>{temp.push(x);return x;};
  try {
    for(const s of live) {
      if(s.edge||s.corner) {
        const env=keep(drawerFrontEnvelope(M,s));
        for(const m of model.meshes.filter(m=>m.key===`front-${s.i+1}`||m.key===`holder-${s.i+1}`)) drawerSolidToMesh(m,keep(keep(drawerMeshToSolid(e,m)).intersect(env)));
      }
      if(!fillet) continue;
      const flat=drawerFrontRing(s,s.edge), clip=keep(M.hull([...flat.map(([x,z])=>[x,s.yf-fillet-1,z]),...flat.map(([x,z])=>[x,s.yf+0.05,z])]));
      for(const m of model.meshes.filter(m=>m.key===`handle-${s.i+1}`)) {
        const solid=keep(drawerMeshToSolid(e,m));
        if(solid.status()!=='NoError') { model.warnings.push(`The fillet of ${m.name} could not be added.`); continue; }
        const turned=keep(solid.rotate([90,0,0])), layers=[];
        const sections=[];
        for(let k=0;k<=16;k++) {
          const t=fillet*k/16;
          const offset=fillet-Math.sqrt(Math.max(0,fillet*fillet-(fillet-t)*(fillet-t)));
          const section=keep(turned.slice(s.yf-t));
          const rings=[];
          for(const part of section.decompose()) {
            keep(part);if(part.area()<1e-6) continue;
            const hull=keep(part.hull());
            const outline=offset>1e-6?keep(hull.offset(offset,'Round',2,48)):hull;
            rings.push(outline.toPolygons()[0].map(([x,y])=>[x,s.yf-t,-y]));
          }
          sections.push(rings);
        }
        // Pair the disconnected feet by proximity, preserving the open center of a pull.
        const center=ring=>ring.reduce((sum,p)=>sum+p[0],0)/ring.length;
        sections.forEach(rings=>rings.sort((a,b)=>center(a)-center(b)));
        for(let k=0;k<sections.length;k++) {
          const current=sections[k], previous=k?sections[k-1]:current.map(ring=>ring.map(([x,y,z])=>[x,y+0.05,z]));
          if(current.length!==previous.length) throw new Error(`The fillet of ${m.name} is too deep for this handle profile. Reduce its size.`);
          for(let i=0;i<current.length;i++) layers.push(keep(M.hull(previous[i].concat(current[i]))));
        }
        if(!layers.length) continue;
        drawerSolidToMesh(m,keep(solid.add(keep(keep(M.union(layers)).intersect(clip)))));
      }
    }
    if(drawerNeedsHousingShaping(d,live)) {
      const R=live[0].corner+d.frontGap, T=d.frontThickness, wall=dims.housingWall;
      for(const m of model.meshes.filter(m=>m.role==='housing')) {
        const single=m.key==='housing', index=single?0:Number(m.key.split('-')[1])-1, cols=single?d.columns:1, rows=single?d.rows:1;
        const mx=single?0:(index%d.columns)*dims.moduleW, mz=single?0:Math.floor(index/d.columns)*dims.moduleStep;
        const fillers=[];
        for(let c=0;c<cols;c++) for(let r=0;r<rows;r++) {
          const fb=drawerFrontBounds(single?dims.housingW:dims.moduleW,single?dims.housingH:dims.moduleH,wall,cols,rows,c,r,d);
          const top=mz+fb.z1+d.frontGap;
          for(const [cx,dir] of [[mx+fb.x0-d.frontGap,1],[mx+fb.x1+d.frontGap,-1]]) {
            const box=keep(keep(M.cube([R+0.01,T,R+0.01])).translate([dir>0?cx-0.01:cx-R,0,top-R]));
            const round=keep(keep(keep(M.cylinder(T+0.2,R,R,48)).rotate([90,0,0])).translate([cx+dir*R,T+0.1,top-R]));
            fillers.push(keep(box.subtract(round)));
          }
        }
        drawerSolidToMesh(m,keep(keep(drawerMeshToSolid(e,m)).add(keep(M.union(fillers)))));
      }
    }
  } finally { for(const x of temp) try { x.delete(); } catch(err) {} }
}
let drawerShapeCache = null;
// Keep these dependencies aligned with drawerShapeEdgesLocal and drawerFrontBounds.
const DRAWER_SHAPING_FIELDS = ['handle','handleFillet','frontOverlap','alignFront','recessFront','recessFrame',
  'frontGap','frontThickness','columns','rows','connectors','connectorClearance','frameWidth','clearance'];
function drawerChangedInputs(previous, current, names) {
  return names.filter((_,i)=>JSON.stringify(previous[i])!==JSON.stringify(current[i]));
}
function sameDrawerShapeMeshes(a,b) {
  return a.length===b.length && a.every((mesh,i)=>{
    const other=b[i];
    return mesh.key===other.key && mesh.name===other.name && mesh.role===other.role &&
      mesh.pos.length===other.pos.length && mesh.idx.length===other.idx.length &&
      mesh.pos.every((value,j)=>value===other.pos[j]) && mesh.idx.every((value,j)=>value===other.idx[j]);
  });
}
async function drawerGeometryWorker(helpers, operation, input, signal, useThree = false, useClipper = false) {
  const started = GEOMETRY_DIAGNOSTICS ? performance.now() : 0;
  if(signal?.aborted) throw new DOMException('The drawer build was cancelled.', 'AbortError');
  const source=document.getElementById('manifold-source');
  if(!source || !source.textContent) throw new Error('Forge could not prepare the drawer. Reload the page and try again.');
  const three=useThree && document.getElementById('three-source');
  if(useThree && (!three || !three.textContent)) throw new Error('Forge could not prepare the drawer. Reload the page and try again.');
  const clipper=useClipper && document.getElementById('clipper-source');
  if(useClipper && (!clipper || !clipper.textContent)) throw new Error('Forge could not prepare the drawer. Reload the page and try again.');
  const declarations=Object.entries(helpers).map(([name,fn])=>`const ${name} = ${fn.toString()};`).join('\n');
  const triangulation=useThree ? `${three.textContent}\nconst TRI_TURN=${JSON.stringify(TRI_TURN)};` : '';
  const polygons=useClipper ? `(function(navigator){${clipper.textContent}\n})(${JSON.stringify({userAgent:navigator.userAgent,appName:navigator.appName})});
    const GU=${GU}, CL=ClipperLib;` : '';
  const diagnostics=`
    const GEOMETRY_DIAGNOSTICS=${GEOMETRY_DIAGNOSTICS ? '{timings:{}}' : 'null'};
    const geometryDiagnosticDuration=${geometryDiagnosticDuration.toString()};`;
  const script=`const window=self; const document={baseURI:${JSON.stringify(document.baseURI)}};\n${triangulation}\n${source.textContent}\n${polygons}\n${diagnostics}\n${declarations}
    self.onmessage=async event=>{
      try {
        const result=await (${operation.toString()})(event.data);
        self.postMessage({result, timings:GEOMETRY_DIAGNOSTICS && GEOMETRY_DIAGNOSTICS.timings});
      } catch(error) { self.postMessage({error:error.message || String(error)}); }
    };`;
  const url=URL.createObjectURL(new Blob([script],{type:'text/javascript'}));
  let worker;
  try { worker=new Worker(url); } finally { URL.revokeObjectURL(url); }
  let abort;
  try {
    const result=await new Promise((resolve,reject)=>{
      abort=()=>{ worker.terminate(); reject(new DOMException('The drawer build was cancelled.', 'AbortError')); };
      if(signal) signal.addEventListener('abort',abort,{once:true});
      worker.onmessage=event=>{
        if(event.data.error) { reject(new Error(event.data.error)); return; }
        if(GEOMETRY_DIAGNOSTICS && event.data.timings) for(const [name,entry] of Object.entries(event.data.timings)) {
          const current=GEOMETRY_DIAGNOSTICS.timings[name] || (GEOMETRY_DIAGNOSTICS.timings[name]={count:0,totalMs:0,lastMs:0});
          current.count+=entry.count; current.totalMs+=entry.totalMs; current.lastMs=entry.lastMs;
        }
        resolve(event.data.result);
      };
      worker.onerror=event=>reject(new Error('Forge could not build the drawer. Reload the page and try again. ('+event.message+')'));
      worker.onmessageerror=()=>reject(new Error('Forge could not build the drawer. Reload the page and try again.'));
      worker.postMessage(input);
    }).finally(()=>{ if(signal) signal.removeEventListener('abort',abort); });
    return result;
  } finally {
    worker.terminate();
    geometryDiagnosticDuration(input.traySettings ? 'trayConstructionWorker' : input.mesh ? 'trayTrimWorker' : 'shapeWorker', started);
  }
}
async function drawerShapeEdges(model,d,dims,shapes,signal) {
  const live=shapes.filter(Boolean);
  if(signal?.aborted) throw new DOMException('The drawer build was cancelled.', 'AbortError');
  if(!live.length || (!live[0].edge && !live[0].corner && (!hasPrintedDrawerHandle(d) || !Number(d.handleFillet)))) return;
  const shapeHousing=drawerNeedsHousingShaping(d,live);
  const selected=model.meshes.filter(m=>/^(front|holder|handle)-\d+$/.test(m.key) || (shapeHousing&&m.role==='housing'));
  const key=JSON.stringify([DRAWER_SHAPING_FIELDS.map(field=>d[field]),dims,shapes]);
  if(drawerShapeCache && drawerShapeCache.key===key && sameDrawerShapeMeshes(selected,drawerShapeCache.input)) {
    geometryDiagnosticCache('shaping', true, 'matching settings and input meshes');
    drawerShapeCache.output.forEach((mesh,i)=>{selected[i].pos=mesh.pos.slice();selected[i].idx=mesh.idx.slice();});
    model.warnings.push(...drawerShapeCache.warnings);
    return;
  }
  let reason=drawerShapeCache ? 'settings or input meshes changed' : 'empty cache';
  if(GEOMETRY_DIAGNOSTICS && drawerShapeCache) {
    const previous=JSON.parse(drawerShapeCache.key), current=JSON.parse(key);
    const changes=drawerChangedInputs(previous[0],current[0],DRAWER_SHAPING_FIELDS);
    changes.push(...drawerChangedInputs(previous.slice(1),current.slice(1),['dimensions','shape descriptors']));
    if(!sameDrawerShapeMeshes(selected,drawerShapeCache.input)) changes.push('input meshes');
    reason='changed: '+changes.join(', ');
  }
  geometryDiagnosticCache('shaping', false, reason);
  const helpers={hasPrintedDrawerHandle,drawerFrontRing,drawerFrontEnvelope,drawerMeshToSolid,drawerSolidToMesh,drawerFrontBounds,drawerNeedsHousingShaping,drawerShapeEdgesLocal};
  const groups=shapeHousing ? null : live.map(shape=>{
    const indices=selected.map((mesh,index)=>({mesh,index}))
      .filter(({mesh})=>['front','holder','handle'].some(role=>mesh.key===`${role}-${shape.i+1}`))
      .map(({index})=>index);
    const input=indices.map(index=>selected[index]);
    const groupKey=JSON.stringify([shape,d.handle,d.handleFillet]);
    const previous=drawerShapeCache?.groups?.find(group=>group.i===shape.i);
    const reused=previous && previous.key===groupKey && sameDrawerShapeMeshes(input,previous.input) ? previous : null;
    return {i:shape.i,shape,indices,input,key:groupKey,reused};
  });
  let result;
  if(!groups) {
    result=await drawerGeometryWorker(helpers,async ({meshes,d,dims,shapes})=>{
      const model={meshes,warnings:[]};
      await drawerShapeEdgesLocal(model,d,dims,shapes);
      return model;
    },{meshes:selected,d,dims,shapes},signal);
  } else {
    const missing=groups.filter(group=>!group.reused);
    const shaped=missing.length ? await drawerGeometryWorker(helpers,async ({meshes,d,dims,shapes})=>{
      const groups=[];
      for(const shape of shapes) {
        const group={i:shape.i,meshes:meshes.filter(mesh=>['front','holder','handle'].some(role=>mesh.key===`${role}-${shape.i+1}`)),warnings:[]};
        await drawerShapeEdgesLocal(group,d,dims,[shape]);
        groups.push(group);
      }
      return groups;
    },{meshes:missing.flatMap(group=>group.input),d,dims,shapes:missing.map(group=>group.shape)},signal) : [];
    result={meshes:selected.slice(),warnings:[]};
    for(const group of groups) {
      const output=group.reused || shaped.find(part=>part.i===group.i);
      group.output=output.meshes || output.output;
      group.warnings=output.warnings;
      group.indices.forEach((index,i)=>{result.meshes[index]=group.output[i];});
      result.warnings.push(...group.warnings);
    }
  }
  if(signal?.aborted) throw new DOMException('The drawer build was cancelled.', 'AbortError');
  const input=selected.map(mesh=>({key:mesh.key,name:mesh.name,role:mesh.role,pos:mesh.pos.slice(),idx:mesh.idx.slice()}));
  const output=result.meshes.map(mesh=>({pos:mesh.pos.slice(),idx:mesh.idx.slice()}));
  drawerShapeCache={
    key,input,output,
    warnings:result.warnings.slice(),
    groups:groups?.map(group=>({i:group.i,key:group.key,
      input:group.indices.map(index=>input[index]),output:group.indices.map(index=>output[index]),warnings:group.warnings.slice()}))
  };
  result.meshes.forEach((mesh,i)=>{selected[i].pos=mesh.pos.slice();selected[i].idx=mesh.idx.slice();});
  model.warnings.push(...result.warnings);
}
function drawerHandleOffset(d, dims) { return d.handleAlignBottom ? -dims.drawerH/2+(d.handle==='knob'?Math.min(d.handleWidth,d.handleHeight):d.handleHeight)/2 : d.handleZ; }
function drawerDepthMetrics(d) {
  const dims=drawerDimensions(d), recessed=d.frontOverlap&&d.alignFront&&d.recessFront;
  const front=d.frontOverlap || d.frontExtraWidth>0 || d.frontExtraHeight>0;
  const thickness=front?d.frontThickness:0;
  const oy=d.frontOverlap?(recessed?thickness:0):d.clearance+thickness;
  const frontY=oy-thickness+0.05, hz=dims.drawerH/2+drawerHandleOffset(d,dims);
  let minY=Math.min(0,front?oy-thickness:oy);
  if(hasPrintedDrawerHandle(d)) {
    let handle;
    if(d.handle==='loop') handle=drawerCurvedPull('h','h',1,d.handleX,frontY,hz,d.handleWidth,d.handleHeight,d.handleDepth,d.handleCurve,d.handleGrip,0);
    else if(d.handle==='square'||d.handle==='angled') handle=drawerAngularPull('h','h',1,d.handleX,frontY,hz,d.handleWidth,d.handleHeight,d.handleDepth,d.handleGrip,d.handle==='angled',0);
    else if(d.handle==='knob') handle=drawerCylinder('h','h',1,d.handleX,frontY,hz,Math.min(d.handleWidth,d.handleHeight)/2,d.handleDepth,0);
    if(handle) minY=Math.min(minY,meshBounds([handle]).y0);
    else minY=Math.min(minY,frontY-d.handleDepth);
  }
  const housing=d.housing==='modular'?dims.moduleD:dims.housingD;
  return {housing,assembly:housing-minY};
}
function syncDrawerDepth(d) {
  const before=drawerDepthMetrics(d), driver=d.depthDriver==='assembly'?'assembly':'housing';
  const target=driver==='assembly'?d.assemblyDepth:d.housingDepth;
  d.depth+=target-before[driver];
  const after=drawerDepthMetrics(d);
  d.housingDepth=after.housing; d.assemblyDepth=after.assembly;
}
function drawerWelder(key, name, slot) {
  const map = new Map(), pos = [], idx = [];
  const vertex = (x, y, z) => {
    const k = `${Math.round(x * 1e4)},${Math.round(y * 1e4)},${Math.round(z * 1e4)}`;
    if (!map.has(k)) { map.set(k, pos.length / 3); pos.push(x, y, z); }
    return map.get(k);
  };
  const triangle = (a, b, c) => { if (a !== b && b !== c && a !== c) idx.push(a, b, c); };
  const face = (points, normal) => {
    const a = points[0], b = points[1], c = points[2];
    const u = [b[0] - a[0], b[1] - a[1], b[2] - a[2]], v = [c[0] - a[0], c[1] - a[1], c[2] - a[2]];
    const cross = [u[1] * v[2] - u[2] * v[1], u[2] * v[0] - u[0] * v[2], u[0] * v[1] - u[1] * v[0]];
    const forward = cross[0] * normal[0] + cross[1] * normal[1] + cross[2] * normal[2] > 0;
    const ids = points.map(p => vertex(...p));
    for (let i = 1; i < ids.length - 1; i++) forward ? triangle(ids[0], ids[i], ids[i + 1]) : triangle(ids[0], ids[i + 1], ids[i]);
  };
  const addBox = (x0, y0, z0, x1, y1, z1) => {
    const p = (x, y, z) => [x, y, z];
    face([p(x0,y0,z0),p(x0,y1,z0),p(x1,y1,z0),p(x1,y0,z0)],[0,0,-1]);
    face([p(x0,y0,z1),p(x1,y0,z1),p(x1,y1,z1),p(x0,y1,z1)],[0,0,1]);
    face([p(x0,y0,z0),p(x1,y0,z0),p(x1,y0,z1),p(x0,y0,z1)],[0,-1,0]);
    face([p(x1,y0,z0),p(x1,y1,z0),p(x1,y1,z1),p(x1,y0,z1)],[1,0,0]);
    face([p(x1,y1,z0),p(x0,y1,z0),p(x0,y1,z1),p(x1,y1,z1)],[0,1,0]);
    face([p(x0,y1,z0),p(x0,y0,z0),p(x0,y0,z1),p(x0,y1,z1)],[-1,0,0]);
  };
  const mesh = () => ({ key, name, slot, pos: new Float32Array(pos), idx: new Uint32Array(idx) });
  return { face, addBox, mesh };
}
function drawerBox(key, name, slot, x0, y0, z0, x1, y1, z1) {
  const W = drawerWelder(key, name, slot); W.addBox(x0, y0, z0, x1, y1, z1); return W.mesh();
}
function drawerPatternHoles(pattern, kind, w, h, cx, cy) {
  if (kind === 'solid') return [];
  const {holes,area} = dividerHoles({ size:{w,h}, div:{band:pattern.border,tabInset:0,pattern:{...pattern,kind}} });
  return gExPolys(holes).filter(poly => {
    const eps=0.002;
    return poly.outer.every(([x,y])=>x>area.x0+eps&&x<area.x1-eps&&y>area.y0+eps&&y<area.y1-eps);
  }).map(poly => {
    if (poly.holes.length) throw new Error('The perforation pattern creates isolated material. Increase the hole spacing.');
    return poly.outer.map(([x,y])=>[x+cx,y+cy]);
  });
}
function drawerFaceWithHoles(W, outer, holes, map, normal) {
  const {pts,tris}=triangulate({outer,holes});
  for (const tri of tris) W.face(tri.map(i=>map(...pts[i])),normal);
}
function drawerHoleWalls(W, holes, map, normal) {
  for (const ring of holes) for (let i=0;i<ring.length;i++) {
    const a=ring[i], b=ring[(i+1)%ring.length], dx=b[0]-a[0], dy=b[1]-a[1];
    W.face([map(...a,0),map(...b,0),map(...b,1),map(...a,1)],normal(-dy,dx));
  }
}
function drawerTray(key, name, slot, w, dep, h, wall, floor, pattern) {
  const W=drawerWelder(key,name,slot),p=(x,y,z)=>[x,y,z],xs=[0,wall,w-wall,w],ys=[0,wall,dep-wall,dep],z0=0,z1=h;
  const floorHoles=drawerPatternHoles(pattern,pattern.floor,w-2*wall,dep-2*wall,w/2,dep/2);
  const sideHoles=drawerPatternHoles(pattern,pattern.sides,dep-2*wall,h-floor,dep/2,(h+floor)/2);
  const floorOuter=[[wall,wall],[w-wall,wall],[w-wall,dep-wall],[wall,dep-wall]];
  for(let i=0;i<3;i++)for(let j=0;j<3;j++){
    const x0=xs[i],x1=xs[i+1],y0=ys[j],y1=ys[j+1];
    if(i===1&&j===1) drawerFaceWithHoles(W,floorOuter,floorHoles,(x,y)=>p(x,y,z0),[0,0,-1]);
    else W.face([p(x0,y0,z0),p(x0,y1,z0),p(x1,y1,z0),p(x1,y0,z0)],[0,0,-1]);
    if(i===0||i===2||j===0||j===2)W.face([p(x0,y0,z1),p(x1,y0,z1),p(x1,y1,z1),p(x0,y1,z1)],[0,0,1]);
  }
  for(let j=0;j<3;j++){
    const y0=ys[j],y1=ys[j+1];
    const outer=[[y0,z0],[y1,z0],[y1,z1],[y0,z1]];
    drawerFaceWithHoles(W,outer,j===1?sideHoles:[],(y,z)=>p(xs[0],y,z),[-1,0,0]);
    drawerFaceWithHoles(W,outer,j===1?sideHoles:[],(y,z)=>p(xs[3],y,z),[1,0,0]);
  }
  for(let i=0;i<3;i++){
    const x0=xs[i],x1=xs[i+1];
    W.face([p(x0,ys[0],z0),p(x1,ys[0],z0),p(x1,ys[0],z1),p(x0,ys[0],z1)],[0,-1,0]);
    W.face([p(x0,ys[3],z0),p(x1,ys[3],z0),p(x1,ys[3],z1),p(x0,ys[3],z1)],[0,1,0]);
  }
  const ix0=xs[1],ix1=xs[2],iy0=ys[1],iy1=ys[2],iz=floor;
  const sideOuter=[[iy0,iz],[iy1,iz],[iy1,z1],[iy0,z1]];
  drawerFaceWithHoles(W,sideOuter,sideHoles,(y,z)=>p(ix0,y,z),[1,0,0]);
  drawerFaceWithHoles(W,sideOuter,sideHoles,(y,z)=>p(ix1,y,z),[-1,0,0]);
  W.face([p(ix0,iy0,z1),p(ix1,iy0,z1),p(ix1,iy0,iz),p(ix0,iy0,iz)],[0,1,0]);
  W.face([p(ix0,iy1,z1),p(ix1,iy1,z1),p(ix1,iy1,iz),p(ix0,iy1,iz)],[0,-1,0]);
  drawerFaceWithHoles(W,floorOuter,floorHoles,(x,y)=>p(x,y,iz),[0,0,1]);
  drawerHoleWalls(W,floorHoles,(x,y,t)=>p(x,y,t*floor),(x,y)=>[x,y,0]);
  for (const x of [0,w-wall]) drawerHoleWalls(W,sideHoles,(y,z,t)=>p(x+t*wall,y,z),(y,z)=>[0,y,z]);
  return Object.assign(W.mesh(),{perforations:{floor:floorHoles.length,sides:sideHoles.length}});
}
function drawerCornerRing(x0,y0,x1,y1,r,style,squareFront=false) {
  if (!r) return [[x0,y0],[x1,y0],[x1,y1],[x0,y1]];
  const n=style==='round'?8:1, out=[];
  for (const [cx,cy,start,front] of [[x1-r,y0+r,-Math.PI/2,true],[x1-r,y1-r,0,false],[x0+r,y1-r,Math.PI/2,false],[x0+r,y0+r,Math.PI,true]]) {
    if(front && squareFront) { out.push([start<0?x1:x0,y0]); continue; }
    for(let i=0;i<=n;i++){const a=start+i*Math.PI/(2*n);out.push([cx+r*Math.cos(a),cy+r*Math.sin(a)]);}
  }
  return out;
}
function drawerMagnetCavity(W,x,y,z,d) {
  const half=(d.magnetDiameter+2*d.magnetTolerance)/2, thick=(d.magnetThickness+2*d.magnetTolerance)/2;
  const x0=x-half,x1=x+half,y0=y-thick,y1=y+thick,z0=z-half,z1=z+half,p=(a,b,c)=>[a,b,c];
  W.face([p(x0,y0,z0),p(x0,y1,z0),p(x1,y1,z0),p(x1,y0,z0)],[0,0,1]);
  W.face([p(x0,y0,z1),p(x1,y0,z1),p(x1,y1,z1),p(x0,y1,z1)],[0,0,-1]);
  W.face([p(x0,y0,z0),p(x1,y0,z0),p(x1,y0,z1),p(x0,y0,z1)],[0,1,0]);
  W.face([p(x1,y0,z0),p(x1,y1,z0),p(x1,y1,z1),p(x1,y0,z1)],[-1,0,0]);
  W.face([p(x1,y1,z0),p(x0,y1,z0),p(x0,y1,z1),p(x1,y1,z1)],[0,-1,0]);
  W.face([p(x0,y1,z0),p(x0,y0,z0),p(x0,y0,z1),p(x0,y1,z1)],[1,0,0]);
}
function drawerMagnetXs(d) {
  return Array.from({length:d.magnetCount},(_,i)=>d.wall+d.width*(i+1)/(d.magnetCount+1));
}
function drawerDetailedHoles(w,dep,h,wall,floor,pattern,d) {
  const depth=dep-wall-d.drawerRearWall, centerY=(wall+dep-d.drawerRearWall)/2;
  return {
    floor:drawerStopFloorHoles(drawerPatternHoles(pattern,pattern.floor,w-2*wall,depth,w/2,centerY),d,w,dep),
    sides:drawerPatternHoles(pattern,pattern.sides,depth,h-floor,centerY,(h+floor)/2)
  };
}
function drawerDetailedTray(key,name,slot,w,dep,h,wall,floor,pattern,d,preparedHoles=null) {
  const W=drawerWelder(key,name,slot), p=(x,y,z)=>[x,y,z];
  const outer=drawerCornerRing(0,0,w,dep,d.outsideRadius,d.outsideCorner,d.frontOverlap&&d.alignFront);
  const inner=drawerCornerRing(wall,wall,w-wall,dep-d.drawerRearWall,d.insideRadius,d.insideCorner,d.frontOverlap&&d.alignFront);
  const slots=drawerSlotPositions(d).map(y=>wall+y);
  const bottom=h-d.slotHeight, half=d.slotWidth/2, rim=Math.max(d.insideRadius,d.outsideRadius), rimBase=h-rim;
  const {floor:floorHoles,sides:allSideHoles}=preparedHoles || drawerDetailedHoles(w,dep,h,wall,floor,pattern,d);
  const sideHoles=allSideHoles.filter(r=>Math.max(...r.map(q=>q[1]))<rimBase-0.001 && (!slots.length || Math.max(...r.map(q=>q[1]))<bottom-0.001));
  const notched=(ring,inset)=>{
    const out=[];
    for(let i=0;i<ring.length;i++) {
      const a=ring[i], b=ring[(i+1)%ring.length]; out.push(a);
      if (Math.abs(a[0]-b[0])>1e-6 || (Math.abs(a[0]-(wall-inset))>1e-6 && Math.abs(a[0]-(w-wall+inset))>1e-6)) continue;
      const dir=Math.sign(b[1]-a[1]), back=a[0]<w/2?wall-d.slotDepth:w-wall+d.slotDepth;
      for(const y of slots.slice().sort((x,y)=>dir*(x-y))) {
        const near=y-dir*half, far=y+dir*half;
        out.push([a[0],near],[back,near],[back,far],[a[0],far]);
      }
    }
    return out;
  };
  drawerFaceWithHoles(W,outer,floorHoles,(x,y)=>p(x,y,0),[0,0,-1]);
  drawerFaceWithHoles(W,inner,floorHoles,(x,y)=>p(x,y,floor),[0,0,1]);
  const walls=(ring,inside)=>{
    for(let i=0;i<ring.length;i++){
      const a=ring[i], b=ring[(i+1)%ring.length], dx=b[0]-a[0],dy=b[1]-a[1];
      const normal=inside?[-dy,dx,0]:[dy,-dx,0];
      const side=Math.abs(dx)<1e-6 && (Math.abs(a[0]-(inside?wall:0))<1e-6 || Math.abs(a[0]-(inside?w-wall:w))<1e-6);
      if(side){
        const lo=Math.min(a[1],b[1]),hi=Math.max(a[1],b[1]), z0=inside?floor:0;
        const outline=[[lo,z0],[hi,z0],[hi,rimBase]];
        if(inside) for(const y of slots.slice().sort((x,y)=>y-x)) outline.push([y+half,rimBase],[y+half,bottom],[y-half,bottom],[y-half,rimBase]);
        outline.push([lo,rimBase]);
        drawerFaceWithHoles(W,outline,sideHoles,(y,z)=>p(a[0],y,z),normal);
      }else W.face([p(...a,inside?floor:0),p(...b,inside?floor:0),p(...b,rimBase),p(...a,rimBase)],normal);
    }
  };
  walls(outer,false); walls(inner,true);
  drawerHoleWalls(W,floorHoles,(x,y,t)=>p(x,y,t*floor),(x,y)=>[x,y,0]);
  for (const x of [0,w-wall]) drawerHoleWalls(W,sideHoles,(y,z,t)=>p(x+t*wall,y,z),(y,z)=>[0,y,z]);
  for(const y of slots) for(const [x,back,normal] of [[wall,wall-d.slotDepth,1],[w-wall,w-wall+d.slotDepth,-1]]) {
    W.face([p(back,y-half,bottom),p(back,y+half,bottom),p(back,y+half,rimBase),p(back,y-half,rimBase)],[normal,0,0]);
    W.face([p(x,y-half,bottom),p(back,y-half,bottom),p(back,y-half,rimBase),p(x,y-half,rimBase)],[0,1,0]);
    W.face([p(x,y+half,bottom),p(back,y+half,bottom),p(back,y+half,rimBase),p(x,y+half,rimBase)],[0,-1,0]);
    W.face([p(x,y-half,bottom),p(back,y-half,bottom),p(back,y+half,bottom),p(x,y+half,bottom)],[0,0,1]);
  }
  const inset=(r,style,z)=>{
    if(!r || z<=h-r)return 0;
    const f=(z-(h-r))/r;
    return style==='chamfer'?r*f:r*(1-Math.sqrt(Math.max(0,1-f*f)));
  };
  let prevOuter=outer,prevInner=notched(inner,0),prevZ=rimBase;
  if(rim) for(let k=1;k<=8;k++) {
    const z=rimBase+rim*k/8, ro=inset(d.outsideRadius,d.outsideCorner,z), ri=inset(d.insideRadius,d.insideRim,z);
    const squareFront=d.frontOverlap&&d.alignFront;
    const nextOuter=drawerCornerRing(ro,squareFront?0:ro,w-ro,dep-ro,d.outsideRadius,d.outsideCorner,squareFront);
    const nextInner=notched(drawerCornerRing(wall-ri,squareFront?wall:wall-ri,w-wall+ri,dep-d.drawerRearWall+ri,d.insideRadius,d.insideCorner,squareFront),ri);
    for(const [oldRing,newRing,inside] of [[prevOuter,nextOuter,false],[prevInner,nextInner,true]]) for(let i=0;i<oldRing.length;i++){
      const j=(i+1)%oldRing.length,a=oldRing[i],b=oldRing[j],dx=b[0]-a[0],dy=b[1]-a[1];
      W.face([p(...a,prevZ),p(...b,prevZ),p(...newRing[j],z),p(...newRing[i],z)],inside?[-dy,dx,0]:[dy,-dx,0]);
    }
    prevOuter=nextOuter;prevInner=nextInner;prevZ=z;
  }
  drawerFaceWithHoles(W,prevOuter,[prevInner],(x,y)=>p(x,y,h),[0,0,1]);
  for(const x of drawerMagnetXs(d)) drawerMagnetCavity(W,x,dep-d.magnetSkin-(d.magnetThickness+2*d.magnetTolerance)/2,floor+d.height/2+(d.magnetRaise||0),d);
  return Object.assign(W.mesh(),{perforations:{floor:floorHoles.length,sides:sideHoles.length},skippedSideHoles:allSideHoles.length-sideHoles.length});
}
// Every front has the same size and the same place relative to its own opening, so any drawer fits any slot.
// With one column a front reaches the housing edges; with several it reaches the middle of each wall. With several
// rows the top edge is the lower of the housing-top and next-row limits, so every row gets the same height.
function drawerFrontBounds(width,height,wall,columns,rows,col,row,d) {
  const openingW=(width-(columns+1)*wall)/columns, openingH=(height-(rows+1)*wall)/rows;
  const inset=d.recessFront&&d.recessFrame?d.frameWidth:0, gap=d.frontGap;
  const x=wall+col*(openingW+wall), z=wall+row*(openingH+wall), side=columns===1?wall:wall/2;
  if(d.recessFront&&!d.recessFrame) return {x0:x+gap,x1:x+openingW-gap,z0:z+d.clearance,z1:z+openingH-gap};
  const top=wall-gap+(!d.recessFront&&rows>1?Math.min(0,d.clearance-gap):0);
  return {
    x0:x-side+gap+inset,
    x1:x+openingW+side-gap-inset,
    z0:z+d.clearance,
    z1:z+openingH+top-inset,
  };
}
function drawerRecessedHousing(W,x,z,width,depth,height,wall,columns,rows,d) {
  const openingW=(width-(columns+1)*wall)/columns, openingH=(height-(rows+1)*wall)/rows, back=depth-d.housingRearWall;
  const openings=[], recesses=[], xs=[0,width], zs=[0,height], ys=[0,d.frontThickness,back,depth];
  for(let c=0;c<columns;c++) for(let r=0;r<rows;r++) {
    const opening={x0:wall+c*(openingW+wall),x1:wall+c*(openingW+wall)+openingW,z0:wall+r*(openingH+wall),z1:wall+r*(openingH+wall)+openingH};
    const f=drawerFrontBounds(width,height,wall,columns,rows,c,r,d);
    const recess={x0:f.x0-d.frontGap,x1:f.x1+d.frontGap,z0:opening.z0,z1:f.z1+d.frontGap};
    openings.push(opening); recesses.push(recess);
    xs.push(opening.x0,opening.x1,recess.x0,recess.x1); zs.push(opening.z0,opening.z1,recess.z0,recess.z1);
  }
  // Without a frame between rows, a recess can end level with the next opening. The strip of housing face left
  // between it and the next recess would touch the wall behind it only along an edge, so it is cut away as well.
  for(let c=0;c<columns;c++) for(let r=0;r+1<rows;r++) {
    const lower=recesses[c*rows+r], upper=recesses[c*rows+r+1], next=openings[c*rows+r+1];
    if(lower.z1>=next.z0-1e-9 && upper.z0>lower.z1) recesses.push({x0:Math.max(lower.x0,upper.x0),x1:Math.min(lower.x1,upper.x1),z0:lower.z1,z1:upper.z0});
  }
  const unique=a=>[...new Set(a.map(v=>Math.round(v*1e4)/1e4))].sort((a,b)=>a-b);
  const X=unique(xs), Z=unique(zs), inside=(rect,a,b)=>a>rect.x0&&a<rect.x1&&b>rect.z0&&b<rect.z1;
  const solid=(i,j,k)=>{
    if(i<0||j<0||k<0||i>=X.length-1||j>=ys.length-1||k>=Z.length-1) return false;
    const a=(X[i]+X[i+1])/2,b=(Z[k]+Z[k+1])/2;
    return j===2 || !(j===0?recesses:openings).some(rect=>inside(rect,a,b));
  };
  const p=(a,b,c)=>[x+a,b,z+c];
  for(let i=0;i<X.length-1;i++) for(let j=0;j<ys.length-1;j++) for(let k=0;k<Z.length-1;k++) {
    if(!solid(i,j,k)) continue;
    const a=X[i],b=X[i+1],c=ys[j],e=ys[j+1],f=Z[k],g=Z[k+1];
    if(!solid(i-1,j,k)) W.face([p(a,c,f),p(a,e,f),p(a,e,g),p(a,c,g)],[-1,0,0]);
    if(!solid(i+1,j,k)) W.face([p(b,c,f),p(b,e,f),p(b,e,g),p(b,c,g)],[1,0,0]);
    if(!solid(i,j-1,k)) W.face([p(a,c,f),p(b,c,f),p(b,c,g),p(a,c,g)],[0,-1,0]);
    if(!solid(i,j+1,k)) W.face([p(a,e,f),p(b,e,f),p(b,e,g),p(a,e,g)],[0,1,0]);
    if(!solid(i,j,k-1)) W.face([p(a,c,f),p(b,c,f),p(b,e,f),p(a,e,f)],[0,0,-1]);
    if(!solid(i,j,k+1)) W.face([p(a,c,g),p(b,c,g),p(b,e,g),p(a,e,g)],[0,0,1]);
  }
}
function drawerHousing(key, name, x, z, width, depth, height, wall, columns, rows, d) {
  const W=drawerWelder(key,name,1), p=(a,b,c)=>[x+a,b,z+c], holes=[], xs=[0],zs=[0];
  const openingW=(width-(columns+1)*wall)/columns, openingH=(height-(rows+1)*wall)/rows, back=depth-(d?d.housingRearWall:wall);
  if(d && drawerFrameActive(d)) {
    drawerRecessedHousing(W,x,z,width,depth,height,wall,columns,rows,d);
  } else {
  for(let c=0;c<columns;c++) xs.push(wall+c*(openingW+wall),wall+c*(openingW+wall)+openingW);
  for(let r=0;r<rows;r++) zs.push(wall+r*(openingH+wall),wall+r*(openingH+wall)+openingH);
  xs.push(width);zs.push(height);
  for(let c=0;c<columns;c++) for(let r=0;r<rows;r++){
    const x0=wall+c*(openingW+wall), x1=x0+openingW, z0=wall+r*(openingH+wall), z1=z0+openingH;
    holes.push([[x0,z0],[x1,z0],[x1,z1],[x0,z1]]);
    W.face([p(x0,back,z0),p(x1,back,z0),p(x1,back,z1),p(x0,back,z1)],[0,-1,0]);
  }
  for(let i=0;i<xs.length-1;i++) for(let j=0;j<zs.length-1;j++){
    const x0=xs[i],x1=xs[i+1],z0=zs[j],z1=zs[j+1];
    if(i%2===0||j%2===0) W.face([p(x0,0,z0),p(x1,0,z0),p(x1,0,z1),p(x0,0,z1)],[0,-1,0]);
    W.face([p(x0,depth,z0),p(x1,depth,z0),p(x1,depth,z1),p(x0,depth,z1)],[0,1,0]);
  }
  drawerHoleWalls(W,holes,(a,b,t)=>p(a,t*back,b),(a,b)=>[a,0,b]);
  for(let j=0;j<zs.length-1;j++){
    const z0=zs[j],z1=zs[j+1];
    W.face([p(0,0,z0),p(0,depth,z0),p(0,depth,z1),p(0,0,z1)],[-1,0,0]);
    W.face([p(width,0,z0),p(width,depth,z0),p(width,depth,z1),p(width,0,z1)],[1,0,0]);
  }
  for(let i=0;i<xs.length-1;i++){
    const x0=xs[i],x1=xs[i+1];
    W.face([p(x0,0,0),p(x1,0,0),p(x1,depth,0),p(x0,depth,0)],[0,0,-1]);
    W.face([p(x0,0,height),p(x1,0,height),p(x1,depth,height),p(x0,depth,height)],[0,0,1]);
  }
  }
  if(d && d.magnetCount) for(let c=0;c<columns;c++) for(let r=0;r<rows;r++){
    const ox=x+wall+c*(openingW+wall)+d.clearance+(d.frontOverlap?0:d.frontExtraWidth/2);
    const oz=z+wall+r*(openingH+wall)+d.clearance;
    for(const mx of drawerMagnetXs(d)) drawerMagnetCavity(W,ox+mx,back+d.magnetSkin+(d.magnetThickness+2*d.magnetTolerance)/2,oz+drawerMagnetZ(d),d);
  }
  return W.mesh();
}
function drawerHandleProfile(radius,height,cz,zmin,sides) {
  const points=Array.from({length:sides},(_,i)=>{const a=2*Math.PI*i/sides;return [radius*Math.cos(a),cz+height/2*Math.sin(a)];});
  const result=[];
  let prev=points[points.length-1],prevIn=prev[1]>=zmin;
  for(const cur of points){
    const curIn=cur[1]>=zmin;
    if(curIn!==prevIn){const t=(zmin-prev[1])/(cur[1]-prev[1]);result.push([prev[0]+t*(cur[0]-prev[0]),zmin]);}
    if(curIn)result.push(cur);
    prev=cur;prevIn=curIn;
  }
  const clean=result.filter((p,i)=>!i||Math.hypot(p[0]-result[i-1][0],p[1]-result[i-1][1])>1e-6);
  if(clean.length>1&&Math.hypot(clean[0][0]-clean[clean.length-1][0],clean[0][1]-clean[clean.length-1][1])<1e-6)clean.pop();
  if(clean.length<3)throw new Error('Move the handle up so at least 0.2 mm remains above the drawer bottom.');
  return clean;
}
function drawerCylinder(key, name, slot, cx, cy, cz, radius, length, zmin) {
  const W = drawerWelder(key, name, slot), n = 24, front = [], back = [];
  const profile=drawerHandleProfile(radius,radius*2,cz,zmin,n);
  for (const [x,z] of profile) { front.push([cx+x,cy-length,z]); back.push([cx+x,cy,z]); }
  W.face(front.slice().reverse(), [0,-1,0]); W.face(back, [0,1,0]);
  for (let i = 0; i < profile.length; i++) {
    const j = (i + 1) % profile.length, a=profile[i],b=profile[j];
    W.face([front[i],front[j],back[j],back[i]],[b[1]-a[1],0,a[0]-b[0]]);
  }
  return W.mesh();
}
function drawerCurvedPull(key, name, slot, cx, cy, cz, width, height, depth, curve, grip, zmin) {
  const W = drawerWelder(key, name, slot), segments = 32;
  const radius = grip ? grip/2 : Math.min(height / 2, width / 6, depth / 3), a = width / 2 - radius, b = depth - radius, rings = [];
  const profile=drawerHandleProfile(radius,height,cz,zmin,24);
  const tangent = theta => { const sin=Math.sin(theta), s2=sin*sin; return [-a*sin,-b*Math.cos(theta)*(1+curve*(3*s2-5*s2*s2))]; };
  for (let i = 0; i <= segments; i++) {
    const theta = Math.PI * i / segments, sin=Math.sin(theta), [dx,dy]=tangent(theta), length = Math.hypot(dx, dy);
    const nx = -dy / length, ny = dx / length, ring = [];
    for (const [u,z] of profile) ring.push([cx + a * Math.cos(theta) + u * nx,
      cy - b * (sin+curve*sin*sin*sin*(1-sin*sin)) + u * ny, z]);
    rings.push(ring);
  }
  W.face(rings[0], [0, 1, 0]); W.face(rings[segments], [0, 1, 0]);
  for (let i = 0; i < segments; i++) for (let j = 0; j < profile.length; j++) {
    const k = (j + 1) % profile.length, u=profile[k][0]-profile[j][0], z=profile[k][1]-profile[j][1];
    const theta = (i + .5) * Math.PI / segments, [dx,dy]=tangent(theta), length = Math.hypot(dx, dy);
    W.face([rings[i][j], rings[i + 1][j], rings[i + 1][k], rings[i][k]],
      [-dy / length * z, dx / length * z, -u]);
  }
  return W.mesh();
}
function drawerAngularPull(key,name,slot,cx,cy,cz,width,height,depth,grip,angled,zmin,blend=0) {
  const W=drawerWelder(key,name,slot), t=grip||Math.min(height,width/5,depth/3);
  const left=cx-width/2, right=cx+width/2, y=cy-depth, inset=angled?width*0.2:0;
  const corners=[[right,cy],[right-inset,y],[left+inset,y],[left,cy],[left+t,cy],[left+inset+t,y+t],[right-inset-t,y+t],[right-t,cy]];
  const ring = corners.flatMap(([x, y], i) => {
    if (!blend || y === cy) return [[x, y]];
    const tangent = ([u,v]) => {
      const length = Math.hypot(u-x,v-y), scale = Math.min(blend / length, 1/3);
      return [(u-x)*scale,(v-y)*scale];
    };
    const a = tangent(corners[(i+7)%8]), b = tangent(corners[(i+1)%8]);
    return Array.from({length:9}, (_, j) => {
      const q = j/8, p = 1-q;
      return [x+p*p*a[0]+q*q*b[0],y+p*p*a[1]+q*q*b[1]];
    });
  });
  const z0=Math.max(zmin,cz-height/2),z1=cz+height/2;
  drawerFaceWithHoles(W,ring,[],(x,y)=>[x,y,z0],[0,0,-1]);
  drawerFaceWithHoles(W,ring,[],(x,y)=>[x,y,z1],[0,0,1]);
  for(let i=0;i<ring.length;i++){
    const a=ring[i],b=ring[(i+1)%ring.length],dx=b[0]-a[0],dy=b[1]-a[1];
    W.face([[...a,z0],[...b,z0],[...b,z1],[...a,z1]],[-dy,dx,0]);
  }
  return W.mesh();
}
async function blendAngularGrip(mesh, radius) {
  const engine = await drawerManifold(), M = engine.Manifold, resources = [];
  const keep = solid => { resources.push(solid); return solid; };
  const b = meshBounds([mesh]);
  try {
    const solid = keep(drawerMeshToSolid(engine, mesh));
    const profile = keep(solid.slice((b.z0+b.z1)/2));
    // Extend the two feet before rounding, then trim them to the original attachment plane.
    const extended = keep(new engine.CrossSection(profile.toPolygons().map(ring => ring.map(([x,y]) =>
      [x, y >= b.y1-1e-4 ? y+2*radius : y]))));
    const core = keep(extended.offset(-radius,'Round',2,24));
    const prism = keep(keep(core.extrude(b.z1-b.z0-2*radius)).translate([0,0,b.z0+radius]));
    const rounded = keep(prism.minkowskiSum(keep(M.sphere(radius,16))));
    const clip = keep(keep(M.cube([b.x1-b.x0+2,b.y1-b.y0+1,b.z1-b.z0+2])).translate([b.x0-1,b.y0-1,b.z0-1]));
    // Rounding can leave slivers that collapse to zero area when the grip is exported.
    const result = keep(keep(rounded.intersect(clip)).simplify(0.001));
    if (result.status() !== 'NoError' || result.isEmpty()) throw new Error('Reduce the grip edge rounding so the angled handle retains a printable grip.');
    drawerSolidToMesh(mesh, result);
  } finally {
    resources.reverse().forEach(solid => solid.delete());
  }
}
// Every drawer has the same grip and rounding it is slow, so it is made once and moved into place.
let drawerGripCache = null;
async function drawerBlendedGrip(key, name, x, y, z, ...shape) {
  const [w, h, depth, grip, angled, bottom, blend] = shape, id = JSON.stringify(shape);
  if (drawerGripCache?.id !== id) {
    const made = drawerAngularPull(key, name, 1, 0, 0, 0, w, h, depth, grip, angled, bottom, blend);
    await blendAngularGrip(made, blend);
    drawerGripCache = { id, mesh: made };
  }
  const { mesh } = drawerGripCache, offset = [x, y, z];
  return { ...mesh, key, name, pos: mesh.pos.map((v, i) => v + offset[i % 3]), idx: mesh.idx.slice() };
}
function drawerAddPart(model, mesh, quantity = 1, role = 'part') {
  if (role === 'part') {
    if (/connector/i.test(mesh.name)) role='connector';
    else if (/^Drawer /.test(mesh.name)) role='tray';
    else if (/^Module /.test(mesh.name)||/^Housing /.test(mesh.name)) role='housing';
    else if (/^handle-/.test(mesh.key)) role='handle';
    else if (/holder/i.test(mesh.name)) role='holder';
  }
  mesh.role=role;
  if (role==='housing') mesh.slot=model.housingSlot;
  if (role==='handle') mesh.slot=model.handleSlot||1;
  if (['tray','front','holder'].includes(role)) mesh.slot=model.drawerSlot;
  const index=(mesh.key.match(/^(?:drawer|handle|holder)-(\d+)/)||[])[1];
  if(index&&['tray','handle'].includes(role)){mesh.assemblyKey=`drawer-${index}`;mesh.assemblyName=mesh.name.replace(/^Drawer /,'Drawer assembly ');}
  if(index&&role==='holder'){mesh.assemblyKey=`drawer-${index}`;}
  model.parts.push({ key: mesh.key, name: mesh.name, slot: mesh.slot, quantity, role });
  model.meshes.push(mesh);
}
let drawerTrayCache = null, drawerLabelCache = null, drawerDividerCache = null;
const DRAWER_PREVIEW_TEMPLATES = new WeakMap();
const DRAWER_MAGNET_FIELDS = ['magnetDiameter','magnetThickness','magnetTolerance','magnetSkin','magnetRaise'];
// Keep these dependencies aligned with drawerTray, drawerDetailedHoles and drawerDetailedTray.
const DRAWER_TRAY_FIELDS = ['width','height','depth','wall','floor','perforation','drawerRearWall',
  'insideRadius','outsideRadius','insideCorner','outsideCorner','insideRim',
  'slotCount','slotMode','slotPositions','slotWidth','slotHeight','slotDepth',
  'magnetCount',...DRAWER_MAGNET_FIELDS,'stopEnabled','stopHoleDiameter','stopPegFit','stopPegSquare','stopPegFlange'];
function drawerPerforationWorkerHelpers() {
  return {drawerPatternHoles,dividerHoles,holeShape,num,clamp,region,gRect,gTotalArea,gArea,gXform,gInter,gUnion,clip,gExPolys};
}
// projectLabels: copies of the project labels by id; a drawer may also carry a saved copy of a label
async function buildDrawerSystem(doc, projectLabels = {}, projectDivider = null, signal = null) {
  const d = doc.drawers; validateDrawerSystem(d);
  const dims = drawerDimensions(d), model = { kind: 'drawers', drawerSlot:d.drawerSlot, housingSlot:d.housingSlot, handleSlot:d.handleSlot, parts: [], meshes: [], previewMeshes: [], warnings: [], info: { interior: [d.width,d.depth,d.height], outside: [dims.housingW,dims.housingD,dims.outsideH],
    assembly:d.housing==='single'?'Print the housing with its closed back on the build plate, then slide the drawers into the openings.':
      'Print each module with its closed back on the build plate, then assemble adjacent modules.' } };
  const jointLayout=(d.jointEnabled || d.dowelEnabled) ? drawerJointLayout(d,dims) : null;
  const trayW = dims.trayW, trayD = dims.trayD, trayH = dims.trayH;
  const front = d.frontOverlap || d.frontExtraWidth > 0 || d.frontExtraHeight > 0, frontThickness = front ? d.frontThickness : 0;
  const openW = dims.openW, openH = dims.openH;
  const wall = dims.housingWall, grid = d.columns * d.rows;
  let dividerMeshes = [];
  if (projectDivider && d.slotCount) {
    const dividerDoc = normalizeLabel(clone(projectDivider));
    const key = JSON.stringify([dividerDoc, SAVED.presets?.shortNames]);
    const library = LIB, uploads = UPLOADS, failures = assetLoadFailures;
    if (drawerDividerCache && drawerDividerCache.key === key && drawerDividerCache.library === library &&
        drawerDividerCache.uploads === uploads && drawerDividerCache.failures === failures) {
      geometryDiagnosticCache('drawerDivider', true, 'matching document and assets');
      dividerMeshes = drawerDividerCache.meshes;
    } else {
      geometryDiagnosticCache('drawerDivider', false, drawerDividerCache ? 'document or assets changed' : 'empty cache');
      dividerMeshes = partMeshes(await buildLabel(dividerDoc));
      if (!signal?.aborted && library === LIB && uploads === UPLOADS && failures === assetLoadFailures &&
          key === JSON.stringify([dividerDoc, SAVED.presets?.shortNames]))
        drawerDividerCache = { key, library, uploads, failures, meshes: dividerMeshes };
    }
  }
  const shapes=[], knobMounts=[], labelMeshes=new Map(), labelPreviewTemplates=new Map(), edge=drawerFrontEdge(d);
  if (d.housing === 'single') {
    drawerAddPart(model,drawerHousing('housing','Housing',0,0,dims.housingW,dims.housingD,dims.housingH,wall,d.columns,d.rows,d),1,'housing');
  }
  const trayName = 'Drawer 1-1';
  const trayKey = JSON.stringify([trayW,trayD,trayH,front,d.frontOverlap&&d.alignFront,
    DRAWER_TRAY_FIELDS.map(field=>!d.magnetCount && DRAWER_MAGNET_FIELDS.includes(field) ? null : d[field])]);
  let trayTemplate = drawerTrayCache?.key === trayKey ? drawerTrayCache.template : null;
  let trayReason=trayTemplate ? 'matching settings' : drawerTrayCache ? 'settings changed' : 'empty cache';
  if(GEOMETRY_DIAGNOSTICS && drawerTrayCache && !trayTemplate) {
    const previous=JSON.parse(drawerTrayCache.key), current=JSON.parse(trayKey);
    const names=['trayWidth','trayDepth','trayHeight','frontTrim','squareFront',...DRAWER_TRAY_FIELDS];
    trayReason='changed: '+drawerChangedInputs(previous.slice(0,5).concat(previous[5]),current.slice(0,5).concat(current[5]),names).join(', ');
  }
  geometryDiagnosticCache('tray', !!trayTemplate, trayReason);
  if (!trayTemplate) {
    if (d.stopEnabled||d.slotCount||d.insideRadius||d.outsideRadius||d.magnetCount||d.drawerRearWall!==d.wall) {
      const helpers={drawerWelder,drawerCornerRing,drawerSlotGap,drawerSlotPositions,drawerMagnetXs,
        drawerMagnetCavity,drawerFaceWithHoles,drawerHoleWalls,triangulate,drawerDetailedTray,drawerMeshIsClosed,drawerTrimFrontWall,
        drawerStopFloorHoles,drawerStopHeadRadius,drawerStopLayout,drawerHasFront,drawerStopBoreTools,addDrawerStopPads,drawerMeshToSolid,drawerSolidToMesh,
        drawerDetailedHoles,...drawerPerforationWorkerHelpers()};
      trayTemplate=await drawerGeometryWorker(helpers,async ({traySettings,front,dims})=>{
        const {name,width,depth,height,wall,floor,pattern,drawers}=traySettings;
        const mesh=drawerDetailedTray('drawer-1',name,1,width,depth,height,wall,floor,pattern,drawers);
        if (drawers.stopEnabled) await addDrawerStopPads(mesh,drawers,dims);
        return front ? await drawerTrimFrontWall(mesh,width,height,wall) : mesh;
      },{traySettings:{name:trayName,width:trayW,depth:trayD,height:trayH,wall:d.wall,floor:d.floor,pattern:d.perforation,drawers:d},front,dims},signal,true,true);
    } else if (d.perforation.floor!=='solid' || d.perforation.sides!=='solid') {
      const helpers={drawerWelder,drawerFaceWithHoles,drawerHoleWalls,triangulate,drawerTray,
        drawerMeshIsClosed,drawerTrimFrontWall,...drawerPerforationWorkerHelpers()};
      trayTemplate=await drawerGeometryWorker(helpers,async ({traySettings,front})=>{
        const {name,width,depth,height,wall,floor,pattern}=traySettings;
        const mesh=drawerTray('drawer-1',name,1,width,depth,height,wall,floor,pattern);
        return front ? await drawerTrimFrontWall(mesh,width,height,wall) : mesh;
      },{traySettings:{name:trayName,width:trayW,depth:trayD,height:trayH,wall:d.wall,floor:d.floor,pattern:d.perforation},front},signal,true,true);
    } else {
      const trayMesh=drawerTray('drawer-1',trayName,1,trayW,trayD,trayH,d.wall,d.floor,d.perforation);
      trayTemplate=front ? await drawerGeometryWorker({drawerMeshIsClosed,drawerTrimFrontWall},
        ({mesh,width,height,wall})=>drawerTrimFrontWall(mesh,width,height,wall),
        {mesh:trayMesh,width:trayW,height:trayH,wall:d.wall},signal) : trayMesh;
    }
    if (!signal?.aborted) drawerTrayCache = { key: trayKey, template: trayTemplate };
  }
  for (const surface of ['floor', 'sides']) {
    if (d.perforation[surface] !== 'solid' && !trayTemplate.perforations[surface])
      model.warnings.push(`No ${surface} perforations fit inside the selected border. Reduce the hole size or border.`);
  }
  if (trayTemplate.skippedSideHoles) model.warnings.push(`${trayTemplate.skippedSideHoles} side perforations were omitted in the divider-slot or upper-rim region.`);
  for (let i=0;i<grid;i++) {
    if (signal?.aborted) throw new DOMException('The drawer build was cancelled.', 'AbortError');
    const row=Math.floor(i/d.columns), col=i%d.columns;
    const moduleGap=0;
    const ox=(d.housing==='single' ? wall+col*(openW+wall)+d.clearance : col*(dims.moduleW+moduleGap)+wall+d.clearance)+(d.frontOverlap?0:d.frontExtraWidth/2);
    const oz=d.housing==='single' ? wall+row*(openH+wall)+d.clearance : row*dims.moduleStep+wall+d.clearance;
    const recessed=d.frontOverlap&&d.alignFront&&d.recessFront;
    const oy=d.frontOverlap ? (recessed?frontThickness:0)-d.pullOut : d.clearance-d.pullOut+frontThickness;
    const suffix=`${row+1}-${col+1}`, key=`drawer-${i+1}`;
    const tray = {...trayTemplate, key, name:`Drawer ${suffix}`, pos:trayTemplate.pos.slice(), idx:trayTemplate.idx.slice(),
      assemblyKey:key, assemblyName:`Drawer assembly ${suffix}`};
    for(let k=0;k<tray.pos.length;k+=3){tray.pos[k]+=ox;tray.pos[k+1]+=oy-dims.frontShift;tray.pos[k+2]+=oz;}
    DRAWER_PREVIEW_TEMPLATES.set(tray, { template:trayTemplate, pos:tray.pos, idx:tray.idx, offset:[ox,oy-dims.frontShift,oz] });
    drawerAddPart(model,tray);
    if (d.stopEnabled) {
      const stops = drawerStopLayout(d,dims);
      stops.pads.forEach((pad,side) => {
        const peg = drawerStopPeg(`stop-peg-${i+1}-${side+1}`,`Stop peg ${suffix} ${side+1}`,d.drawerSlot,
          ox+pad.x,oy-dims.frontShift+pad.y,oz,d.floor,2*stops.radius,d.stopPegSquare,d.stopPegFlange);
        peg.assemblyKey=peg.key; peg.assemblyName=peg.name;
        drawerAddPart(model,peg,1,'stop-peg');
      });
    }
    if(dividerMeshes.length) {
      const slots=drawerSlotPositions(d).slice().sort((a,b)=>a-b);
      const slotY=oy-dims.frontShift+d.wall+slots.reduce((best,p)=>Math.abs(p-d.depth/4)<Math.abs(best-d.depth/4)?p:best);
      const bounds=meshBounds(dividerMeshes);
      if(bounds.x1-bounds.x0>d.width+2*d.slotDepth || bounds.y1-bounds.y0>drawerDividerHeight(d)+0.011 || bounds.z1-bounds.z0>d.slotWidth-2*d.clearance ||
          projectDivider.size.w-2*projectDivider.div.tabInset>d.width-2*d.clearance || projectDivider.div.tabH<d.height-d.slotHeight-drawerDividerOffset(d)-0.011)
        model.warnings.push(`Project divider ${suffix} may not fit the slot. Use automatic sizing or size it to the drawer.`);
      for(const source of dividerMeshes) {
        const pos=new Float32Array(source.pos),idx=new Uint32Array(source.idx);
        for(let k=0;k<pos.length;k+=3){const x=pos[k],y=pos[k+1],z=pos[k+2];pos[k]=ox+trayW/2+x;pos[k+1]=slotY-z+(bounds.z0+bounds.z1)/2;pos[k+2]=oz+d.floor+drawerDividerOffset(d)+y+projectDivider.size.h/2;}
        const m=Object.assign({},source,{pos,idx,key:`divider-${i+1}-${source.key}`,name:`${source.name} ${suffix}`,role:'divider',assemblyKey:`divider-${i+1}`,assemblyName:`Divider ${suffix}`});
        drawerAddPart(model,m,1,'divider');
      }
    }
    const frontY=oy-frontThickness+0.05;
    const moduleX=col*(dims.moduleW+moduleGap), moduleZ=row*dims.moduleStep;
    const aligned=d.frontOverlap&&d.alignFront;
    const fb=aligned?drawerFrontBounds(d.housing==='modular'?dims.moduleW:dims.housingW,d.housing==='modular'?dims.moduleH:dims.housingH,wall,d.housing==='modular'?1:d.columns,d.housing==='modular'?1:d.rows,d.housing==='modular'?0:col,d.housing==='modular'?0:row,d):null;
    const frontX0=aligned?(d.housing==='modular'?moduleX:0)+fb.x0:ox-dims.frontExtension/2;
    const frontX1=aligned?(d.housing==='modular'?moduleX:0)+fb.x1:ox+trayW+dims.frontExtension/2;
    const frontZ0=oz;
    const frontZ1=aligned?(d.housing==='modular'?moduleZ:0)+fb.z1:oz+dims.drawerH;
    const centerX=(frontX0+frontX1)/2, centerZ=frontZ0+dims.drawerH/2, frontW=frontX1-frontX0, frontH=frontZ1-frontZ0;
    const insetHolder=front&&d.labelMode==='holder', holderBack=insetHolder?d.holderBackThickness:0;
    const holderLip=Number(d.holderLipThickness), holderGap=0.1;
    const slotDepth=insetHolder?frontThickness-holderBack-holderLip-2*holderGap:2.5;
    if(insetHolder&&slotDepth<0.5) throw new Error('Increase front plate thickness to leave room for the label holder.');
    if (front) {
      const face=drawerBox(`front-${i+1}`,`Front plate ${suffix}`,1,frontX0,insetHolder?oy-holderBack:oy-frontThickness,frontZ0,frontX1,d.frontOverlap?oy:oy+Math.min(0.5,d.wall/2),frontZ1);
      face.assemblyKey=key; face.assemblyName=`Drawer assembly ${suffix}`;
      drawerAddPart(model,face,1,'front');
      shapes[i]={i,x0:frontX0,x1:frontX1,z0:frontZ0,z1:frontZ1,yf:oy-frontThickness,yb:d.frontOverlap?oy:oy+Math.min(0.5,d.wall/2),edge,corner:Number(d.frontCornerRadius),style:d.frontEdge};
      shapes[i].overhangLeft = Math.max(0, ox-frontX0);
      shapes[i].overhangRight = Math.max(0, frontX1-ox-trayW);
    }
    if (d.handle === 'purchased') {
      const plate = front ? model.meshes.find(mesh => mesh.key === `front-${i+1}`) : tray;
      const start = front ? shapes[i].yf : oy;
      const back = front ? shapes[i].yb : oy + d.wall;
      knobMounts.push({i,plate,start,back,x:ox+trayW/2,z:oz+d.floor+knobHeadRadius(d),insetHolder});
    }
    if(hasPrintedDrawerHandle(d)){
      const hx=centerX+d.handleX, hz=centerZ+drawerHandleOffset(d,dims), hw=d.handleWidth, hh=d.handleHeight, hd=d.handleDepth;
      const top=hz+(d.handle==='knob'?Math.min(hw,hh):hh)/2;
      if(Math.abs(d.handleX)+hw/2>frontW/2-(front?edge:0)+1e-9 || top>frontZ1-(front?edge:0)+1e-9 || top<frontZ0+0.2) throw new Error(`Handle on drawer ${suffix} must fit across the flat part of the front and leave at least 0.2 mm above the drawer bottom.`);
      if(d.handle==='loop') drawerAddPart(model,drawerCurvedPull(`handle-${i+1}`,`Curved pull handle ${suffix}`,1,hx,frontY,hz,hw,hh,hd,d.handleCurve,d.handleGrip,frontZ0));
      else if(d.handle==='square'||d.handle==='angled') {
        const angled = d.handle === 'angled', blend = angled ? d.handleEdgeBlend : 0;
        const key = `handle-${i+1}`, name = `${angled?'Angled':'Square'} pull handle ${suffix}`;
        drawerAddPart(model, blend > 0 ? await drawerBlendedGrip(key,name,hx,frontY,hz,hw,hh,hd,d.handleGrip,angled,frontZ0-hz,blend)
          : drawerAngularPull(key,name,1,hx,frontY,hz,hw,hh,hd,d.handleGrip,angled,frontZ0,blend));
      }
      else if(d.handle==='knob') drawerAddPart(model,drawerCylinder(`handle-${i+1}`,`Knob ${suffix}`,1,hx,frontY,hz,Math.min(hw,hh)/2,hd,frontZ0));
      else if(d.handle==='recessed'){
        const t=Math.max(1.2,hh*.2);
        const z0=Math.max(frontZ0,hz-hh/2),z1=hz+hh/2;
        drawerAddPart(model,drawerBox(`handle-${i+1}`,`Recessed grip frame ${suffix}`,1,hx-hw/2,frontY-hd,z0,hx-hw/2+t,frontY,z1));
        drawerAddPart(model,drawerBox(`handle-${i+1}`,`Recessed grip frame ${suffix}`,1,hx+hw/2-t,frontY-hd,z0,hx+hw/2,frontY,z1));
        if(hz-hh/2+t>z0) drawerAddPart(model,drawerBox(`handle-${i+1}`,`Recessed grip frame ${suffix}`,1,hx-hw/2,frontY-hd,z0,hx+hw/2,frontY,Math.min(z1,hz-hh/2+t)));
      } else {
        drawerAddPart(model,drawerBox(`handle-${i+1}`,`Bar handle ${suffix}`,1,hx-hw/2,frontY-hd,Math.max(frontZ0,hz-hh/2),hx+hw/2,frontY,hz+hh/2));
      }
    }
    if(d.housing==='modular'){
      const mw=dims.moduleW,mh=dims.moduleH,md=dims.moduleD, x=col*(mw+moduleGap),z=row*dims.moduleStep;
      drawerAddPart(model,drawerHousing(`module-${i+1}`,`Module housing ${suffix}`,x,z,mw,md,mh,wall,1,1,d),1,'housing');
    }
    if(d.magnetCount) {
      const depth=d.magnetThickness+2*d.magnetTolerance;
      const back=dims.moduleD-d.housingRearWall;
      const drawerY=oy-dims.frontShift+trayD-d.magnetSkin-depth/2, housingY=back+d.magnetSkin+depth/2;
      for(const [j,mx] of drawerMagnetXs(d).entries()) for(const [side,y] of [['drawer',drawerY],['housing',housingY]]) {
        const m=drawerCylinder(`magnet-preview-${i+1}-${side}-${j+1}`,`Preview magnet ${side} ${suffix}`,1,ox+mx,y+d.magnetThickness/2,oz+drawerMagnetZ(d),d.magnetDiameter/2,d.magnetThickness,-Infinity);
        m.role='magnet-preview'; model.previewMeshes.push(m);
        const half=(d.magnetDiameter+2*d.magnetTolerance)/2;
        const cavity=drawerBox(`cavity-preview-${i+1}-${side}-${j+1}`,`Magnet cavity ${side} ${suffix}`,1,ox+mx-half,y-depth/2,oz+drawerMagnetZ(d)-half,ox+mx+half,y+depth/2,oz+drawerMagnetZ(d)+half);
        cavity.role='cavity-preview'; model.previewMeshes.push(cavity);
      }
    }
    addDrawerCardPreview(model, d, i, suffix, ox+trayW/2, oy-dims.frontShift+d.wall+d.depth/4, oz+d.floor);
    const selection=d.labels[i];
    const saved=selection && (selection.label || (projectLabels||{})[selection.labelId]);
    if(selection && !saved) model.warnings.push(`The label chosen for drawer ${suffix} is no longer in the project. Choose another label.`);
    if(d.labelMode!=='none'){
      let labelW=d.labelWidth,labelH=d.labelHeight,labelDoc=null,meshes=[],meshSources=[];
      if(saved){
        labelDoc=normalizeLabel(clone(saved));
        if (drawerToploaderLocked(d)) fitDocumentToDrawer(labelDoc,d,!!labelDoc.drawerFitReference);
        const key=JSON.stringify([labelDoc,SAVED.presets?.shortNames]);
        let template=labelMeshes.get(key);
        geometryDiagnosticCache('labelsWithinBuild', !!template, template ? 'matching label document' : 'label not yet generated');
        if(!template) {
          const library=LIB, uploads=UPLOADS, failures=assetLoadFailures;
          if(drawerLabelCache && drawerLabelCache.key===key && drawerLabelCache.library===library &&
              drawerLabelCache.uploads===uploads && drawerLabelCache.failures===failures) {
            geometryDiagnosticCache('drawerLabel', true, 'matching document and assets');
            template=drawerLabelCache.template;
          } else {
            geometryDiagnosticCache('drawerLabel', false, drawerLabelCache ? 'document or assets changed' : 'empty cache');
            template=partMeshes(await buildLabel(labelDoc));
            if(!signal?.aborted && library===LIB && uploads===UPLOADS && failures===assetLoadFailures &&
                key===JSON.stringify([labelDoc,SAVED.presets?.shortNames]))
              drawerLabelCache={key,library,uploads,failures,template};
          }
          if(library===LIB && uploads===UPLOADS && failures===assetLoadFailures &&
              key===JSON.stringify([labelDoc,SAVED.presets?.shortNames])) labelMeshes.set(key,template);
        }
        meshSources=template;
        meshes=template.map(m=>({...m,pos:m.pos.slice(),idx:m.idx.slice()}));
        labelW=Number(labelDoc.size.w); labelH=Number(labelDoc.size.h);
      }
      const usableW=d.labelMode==='holder'?drawerHolderWidthLimit(d,frontW):frontW-2*d.wall-2;
      const usableH=frontH-(d.labelMode==='holder' && d.holderSize==='toploader' ? drawerHolderBottomMargin(d) : 2*d.wall);
      const availW=d.labelMode==='holder'?d.labelWidth:usableW;
      const availH=d.labelMode==='holder'?d.labelHeight:usableH-(!hasPrintedDrawerHandle(d)?0:d.handleHeight+2);
      if(availW>usableW+1e-6 || availH>usableH+1e-6 || availH<=0) throw new Error(`The label area on drawer ${suffix} exceeds the available front area. Reduce its size or adjust the handle.`);
      if(d.labelMode==='holder'&&(availW<=2*holderGap||availH<=holderGap)) throw new Error('The label holder is too small to leave insertion clearance.');
      const labelBounds=meshes.length?meshBounds(meshes):null;
      const labelDepth=labelDoc?Number(labelDoc.size.t):0;
      const xyScale=Math.min((availW-(d.labelMode==='holder'?2*d.labelClearX:0))/labelW,(availH-(d.labelMode==='holder'?2*d.labelClearY:0))/labelH);
      const sizingDepth=labelDoc?labelDoc.size.t:0;
      const fitScale=Math.min(xyScale,d.labelMode==='holder'&&sizingDepth>0?(slotDepth-d.labelClearDepth)/sizingDepth:Infinity);
      if(fitScale<=0) throw new Error('Reduce the label clearances or increase the holder dimensions.');
      if(saved&&fitScale<1-1e-7&&d.labelFit==='original'&&!drawerToploaderLocked(d)) throw new Error(`Label ${i+1} is ${r2(labelW)} x ${r2(labelH)} x ${r2(labelDepth)} mm and does not fit the ${r2(availW)} x ${r2(availH)} mm front area${d.labelMode==='holder'?` with ${r2(slotDepth)} mm insert depth`:''}.`);
      const projectLabel=!!(selection&&!selection.label);
      const scale=drawerToploaderLocked(d)?1:d.labelFit==='fit'?(d.autoFit&&projectLabel?Math.min(1,fitScale):fitScale):1;
      const symbolScale=drawerToploaderLocked(d)?1:d.labelFit==='fit'?(d.autoFit&&projectLabel?Math.min(1,xyScale):xyScale):1;
      const labelCenterZ=frontZ1-(d.labelMode==='holder'?0:d.wall)-availH/2;
      const labelBackY=insetHolder?oy-holderBack-holderGap:frontY-holderGap;
      const areaW=d.labelMode==='holder'?availW:labelW*scale, areaH=d.labelMode==='holder'?availH:labelH*scale;
      const handleX0=centerX+d.handleX-d.handleWidth/2, handleX1=centerX+d.handleX+d.handleWidth/2;
      const handleZ=centerZ+drawerHandleOffset(d,dims), handleZ0=handleZ-d.handleHeight/2, handleZ1=handleZ+d.handleHeight/2;
      if((saved||d.labelMode==='holder') && hasPrintedDrawerHandle(d) && centerX-areaW/2<handleX1 && centerX+areaW/2>handleX0 &&
          labelCenterZ-areaH/2<handleZ1 && labelCenterZ+areaH/2>handleZ0) {
        throw new Error(`The label or holder and handle overlap on drawer ${suffix}. Move or resize one of them.`);
      }
      if(saved&&meshes.length){
        for(const [index,m] of meshes.entries()){
          const pos=m.pos;
          for(let k=0;k<pos.length;k+=3){
            const x=pos[k],y=pos[k+1],z=pos[k+2], raised=Math.max(0,z-labelDoc.size.t);
            const depth=(z-labelBounds.z0-raised)*scale+raised*symbolScale;
            pos[k]=centerX+x*scale;pos[k+1]=(d.labelMode==='holder'?labelBackY-depth:frontY-z*scale);pos[k+2]=labelCenterZ+y*scale;
          }
          m.key=`label-${i+1}-${m.key}`;m.name=`${m.name} ${suffix}`;
          m.assemblyKey=`label-${i+1}`;
          m.assemblyName=`Removable label ${suffix}`;
          if (m.pos.length >= 3 && m.idx.length) {
            let template=labelPreviewTemplates.get(meshSources[index]);
            if (!template) {
              template={pos:m.pos,idx:m.idx};
              labelPreviewTemplates.set(meshSources[index],template);
            }
            const offset=[m.pos[0]-template.pos[0],m.pos[1]-template.pos[1],m.pos[2]-template.pos[2]];
            DRAWER_PREVIEW_TEMPLATES.set(m,{template,pos:m.pos,idx:m.idx,offset});
          }
          drawerAddPart(model,m,1,'label');
        }
        if(d.labelMode==='holder') addDrawerLabelHolder(model,i+1,suffix,centerX-availW/2,labelCenterZ-availH/2,availW,availH,frontY,slotDepth,holderLip,holderGap,Math.min(0.2,d.wall/2),d.holderLipWidth,insetHolder?{x0:frontX0,x1:frontX1,z0:frontZ0,backY:oy-holderBack}:null);
      }else if(d.labelMode==='holder'){
        addDrawerLabelHolder(model,i+1,suffix,centerX-availW/2,labelCenterZ-availH/2,availW,availH,frontY,slotDepth,holderLip,holderGap,Math.min(0.2,d.wall/2),d.holderLipWidth,insetHolder?{x0:frontX0,x1:frontX1,z0:frontZ0,backY:oy-holderBack}:null);
      }
      if(saved&&d.labelFit==='fit'&&Math.abs(scale-1)>1e-6) model.warnings.push(`Label ${i+1} scaled to ${Math.round(scale*100)}% to fit.`);
    }
  }
  await drawerShapeEdges(model,d,dims,shapes,signal);
  for (const mount of knobMounts) {
    const lowerStop = mount.insetHolder && model.meshes.find(mesh => mesh.key === `holder-${mount.i+1}` && mesh.name.startsWith('Label holder lower stop '));
    await cutDrawerKnobMount(lowerStop ? [mount.plate,lowerStop] : [mount.plate], d, mount);
  }
  const guidesBuilt = d.antiTipGuides ? await addDrawerAntiTipGuides(model, d, dims, dividerMeshes) : false;
  await blendDrawerHousingEdges(model, d, dims, edge);
  if (jointLayout) {
    const blendSize=drawerJointBlendSize(d,dims,jointLayout);
    for (const mesh of model.meshes.filter(mesh=>mesh.role==='housing')) await cutDrawerJoints(mesh,d,jointLayout,blendSize);
    if (d.jointEnabled) model.info.assembly+=` Heat-set inserts into the side pilots and ${jointLayout.pockets?'turn the screws from the corner pockets with a short hex key or a right-angle driver':'use a compact right-angle driver in the rear pockets'}. Screw length under the head: ${r2(d.jointGrip+3)} to ${r2(d.jointGrip+d.jointInsertLength+d.jointPilotExtra)} mm for touching housings; test fit before use.`;
    if (d.jointEnabled && !jointLayout.pockets && d.jointBlend!=='off' && jointLayout.features.some(f=>f.kind==='slot') && !blendSize)
      model.warnings.push('No common pocket blend fits the conservative clearance limits; all screw pockets remain unblended.');
    if (d.dowelEnabled) model.info.assembly+=' Press pins halfway into the press-fit holes and insert the other halves into the slip-fit holes. Dowels provide alignment, not positive retention; test the fits before use.';
    if (d.jointEnabled && !jointLayout.pockets && (jointLayout.offsetX > d.jointOffsetX || jointLayout.offsetZ > d.jointOffsetZ))
      model.warnings.push(`Screw-joint corner offsets adjusted to ${r2(jointLayout.offsetX)} mm horizontally and ${r2(jointLayout.offsetZ)} mm vertically to avoid collisions.`);
    if (d.dowelEnabled && !jointLayout.pockets && (jointLayout.dowelOffsetX > d.dowelOffsetX || jointLayout.dowelOffsetZ > d.dowelOffsetZ))
      model.warnings.push(`Dowel corner offsets adjusted to ${r2(jointLayout.dowelOffsetX)} mm horizontally and ${r2(jointLayout.dowelOffsetZ)} mm vertically to avoid collisions.`);
  }
  if (d.stopEnabled) {
    const housings=model.meshes.filter(mesh=>mesh.role==='housing');
    const cut=await drawerGeometryWorker({drawerStopHeadRadius,drawerStopLayout,drawerHasFront,drawerCornerRing,meshBounds,drawerMeshToSolid,drawerSolidToMesh,drawerMeshIsClosed,cutDrawerStopTracks},
      ({meshes,d,dims})=>cutDrawerStopTracks(meshes,d,dims),{meshes:housings,d,dims},signal);
    cut.forEach((mesh,i)=>{housings[i].pos=mesh.pos;housings[i].idx=mesh.idx;});
    model.info.stopTravel=drawerStopLayout(d,dims).maxOpening;
    model.info.assembly+=' Print the stop pegs head-down and check the hole size with the peg test print. Insert each empty drawer without pegs, then press both pegs down until their heads are flush with the inside floor. Use the small recess beside each head to lift it for removal. Confirm access in the printed housing.';
    if (!guidesBuilt) model.warnings.push('Drawer stops have no anti-tip guides: lifting the drawer may release the pegs from their tracks. Test the assembly before use.');
  }
  if (d.gridfinityTop || d.gridfinityBottom) await addDrawerGridfinity(model, d);
  if(d.magnetCount) {
    const drawerPause=drawerMagnetZ(d)+(d.magnetDiameter+2*d.magnetTolerance)/2;
    const housingPause=d.housingRearWall-d.magnetSkin;
    model.info.assembly+=` Insert drawer magnets before the roof at ${r2(drawerPause)} mm and housing magnets before the roof at ${r2(housingPause)} mm above their build plates. Check the slicer layer and magnet polarity.`;
  }
  validateDrawerPrintability(model,d);
  return model;
}
function addDrawerCardPreview(model, d, index, suffix, x, y, z) {
  const type = drawerCardPreview(d), size = DRAWER_CARD_SIZES[type], horizontal = d.orientation === 'horizontal';
  const sleeve = DRAWER_CARD_SIZES.sleeve.d, sleevedDepth = DRAWER_CARD_SIZES.card.d+sleeve;
  const dimensions = name => {
    const {h,w,d} = DRAWER_CARD_SIZES[name];
    return horizontal ? {w:h,h:w,d} : {w,h,d};
  };
  const height = dimensions(type).h;
  const add = (material, x0, y0, z0, x1, y1, z1) => {
    const mesh = drawerBox(`card-preview-${index+1}`, `Card preview ${suffix}`, 1, x0,y0,z0,x1,y1,z1);
    mesh.role = 'card-preview';
    mesh.cardSurface = material;
    model.previewMeshes.push(mesh);
  };
  const plate = (name, depth, film) => {
    const {w,h} = dimensions(name), left=x-w/2, right=x+w/2, bottom=z+(height-h)/2, top=bottom+h;
    const front=y-depth/2, back=y+depth/2;
    if (name === 'card') { add('card',left,front,bottom,right,back,top); return; }
    const border = name === 'sleeve' ? 0.6 : 1;
    add(name,left,front,bottom,left+border,back,top);
    add(name,right-border,front,bottom,right,back,top);
    add(name,left+border,front,bottom,right-border,back,bottom+border);
    add(name+'-film',left+border,front,bottom+border,right-border,front+film,top);
    add(name === 'sleeve' ? name : name+'-film',left+border,back-film,bottom+border,right-border,back,top);
  };
  plate('card',DRAWER_CARD_SIZES.card.d);
  if (type !== 'card') plate('sleeve',sleevedDepth,sleeve/2);
  if (type === 'toploader') plate('toploader',size.d,0.15);
  if (index===0 && (dimensions(type).w>d.width || (type==='sleeve'?sleevedDepth:size.d)>d.depth)) model.warnings.push('The preview card exceeds the drawer interior.');
}
async function cutDrawerKnobMount(meshes, d, {x,z,start,back}) {
  const engine = await drawerManifold(), M = engine.Manifold, resources = [];
  const keep = solid => { resources.push(solid); return solid; };
  const cutter = (depth, frontRadius, rearRadius, y) => {
    const axial = keep(M.cylinder(depth, frontRadius, rearRadius, 64));
    return keep(keep(axial.rotate([-90,0,0])).translate([x,y,z]));
  };
  try {
    const bore = d.knobHoleDiameter / 2, extra = 0.05;
    const tools = [cutter(back-start+2*extra, bore, bore, start-extra)];
    if (d.knobSinkDepth > 0) {
      const radius = d.knobSinkDiameter / 2, depth = d.knobSinkDepth;
      const overrun = Math.min(extra, depth/10);
      if (d.knobSeat === 'counterbore') tools.push(cutter(depth+overrun, radius, radius, back-depth));
      else tools.push(cutter(depth+overrun, bore, radius+(radius-bore)*overrun/depth, back-depth));
    }
    const tool = keep(M.union(tools));
    for (const mesh of meshes) {
      const solid = keep(drawerMeshToSolid(engine, mesh)), cut = keep(solid.subtract(tool));
      if (cut.status() !== 'NoError' || cut.isEmpty()) throw new Error('Could not cut the purchased knob mount in ' + mesh.name + '.');
      drawerSolidToMesh(mesh, cut);
    }
  } finally {
    resources.reverse().forEach(solid => solid.delete());
  }
}
async function cutDrawerJoints(mesh, d, layout, blendSize=0) {
  const engine=await drawerManifold(), M=engine.Manifold, resources=[];
  const keep=solid=>{resources.push(solid);return solid;};
  const b=meshBounds([mesh]);
  const eps=0.05, tools=[];
  try {
    for (const feature of layout.features) {
      const {side,kind,position}=feature;
      const dowel=kind==='press'||kind==='slip';
      const bottom=b.y1-d.housingRearWall+drawerPocketSkin(d);
      const y=dowel?b.y1-d.housingRearWall/2:(bottom+b.y1)/2;
      const length=dowel?d.dowelLength/2+(kind==='slip'?d.dowelSlipExtra:0):kind==='insert'?d.jointInsertLength+d.jointPilotExtra:d.jointGrip;
      const radius=(dowel?drawerDowelDiameter(d,kind):kind==='insert'?d.jointPilotDiameter:d.jointScrewClearance)/2;
      const vertical=side==='Left'||side==='Right', positive=side==='Left'||side==='Bottom';
      const axial=keep(M.cylinder(length+(dowel?eps:2*eps),radius,radius,48));
      const rotated=vertical?keep(axial.rotate([0,positive?90:-90,0])):
        positive?axial:keep(axial.rotate([0,180,0]));
      const point=vertical?[positive?b.x0-eps:b.x1+eps,y,b.z0+position]:
        [b.x0+position,y,positive?b.z0-eps:b.z1+eps];
      tools.push(keep(rotated.translate(point)));
      if (kind==='slot' && !layout.pockets) {
        const half=d.jointPocketWidth/2;
        const start=d.jointGrip, end=start+d.jointPocketLength;
        if (blendSize>0) {
          const taper=Math.min(half,d.jointPocketLength-d.jointHeadDiameter);
          const pointAt=(distance,height,across)=>vertical?
            [positive?b.x0+distance:b.x1-distance,height,b.z0+position+across]:
            [b.x0+position+across,height,positive?b.z0+distance:b.z1-distance];
          const levels=[[bottom,half],[b.y1-blendSize,half]];
          const steps=d.jointBlend==='round'?12:1;
          for(let i=1;i<=steps;i++) {
            const v=i/steps, flare=d.jointBlend==='round'?blendSize*(1-Math.sqrt(1-v*v)):blendSize*v;
            levels.push([b.y1-blendSize+blendSize*v,half+flare]);
          }
          levels.push([b.y1+eps,half+blendSize]);
          for(let i=0;i<levels.length-1;i++) {
            if (levels[i+1][0]-levels[i][0]<1e-8) continue;
            const points=[];
            for(const [height,width] of [levels[i],levels[i+1]]) {
              for(const distance of [start,end-taper]) for(const across of [-width,width])
                points.push(pointAt(distance,height,across));
              points.push(pointAt(end,height,0));
            }
            tools.push(keep(M.hull(points)));
          }
          continue;
        }
        const x0=vertical?(positive?b.x0+start:b.x1-end):b.x0+position-half;
        const x1=vertical?(positive?b.x0+end:b.x1-start):b.x0+position+half;
        const z0=vertical?b.z0+position-half:(positive?b.z0+start:b.z1-end);
        const z1=vertical?b.z0+position+half:(positive?b.z0+end:b.z1-start);
        const box=keep(M.cube([x1-x0,b.y1-bottom+eps,z1-z0]));
        tools.push(keep(box.translate([x0,bottom,z0])));
      }
    }
    for (const {box} of layout.pockets||[]) {
      const y0=b.y1-d.housingRearWall+drawerPocketSkin(d), r=2, posts=[];
      for (const x of [b.x0+box.x0+r,b.x0+box.x1-r]) for (const z of [b.z0+box.z0+r,b.z0+box.z1-r])
        posts.push(keep(keep(M.cylinder(b.y1-y0+eps,r,r,32).rotate([-90,0,0])).translate([x,y0,z])));
      tools.push(keep(M.hull(posts)));
    }
    if (!tools.length) return;
    const solid=keep(drawerMeshToSolid(engine,mesh)), cutter=keep(M.union(tools)), cut=keep(solid.subtract(cutter));
    if (solid.status()!=='NoError' || cut.status()!=='NoError' || cut.isEmpty())
      throw new Error(`Could not create housing joints in ${mesh.name}.`);
    const components=cut.decompose();
    try {
      if (components.filter(component=>component.volume()>1e-8).length!==1)
        throw new Error(`Housing joints would disconnect material in ${mesh.name}. Adjust the joint dimensions.`);
    } finally { components.forEach(component=>component.delete()); }
    drawerSolidToMesh(mesh,cut);
    if (!drawerMeshIsClosed(mesh)) throw new Error(`Housing-joint geometry in ${mesh.name} is not closed.`);
  } finally { resources.reverse().forEach(solid=>solid.delete()); }
}
async function addDrawerAntiTipGuides(model, d, dims, dividerMeshes) {
  const {projection,gap,leadIn,setback} = drawerGuideDimensions(d);
  const bottom = d.clearance + dims.trayH + gap;
  const height = dims.openH - bottom;
  const back = dims.moduleD - d.housingRearWall;
  const seating = d.frontOverlap ? (d.alignFront && d.recessFront ? d.frontThickness : 0) : d.clearance + (drawerHasFront(d) ? d.frontThickness : 0);
  const start = seating + setback;
  const divider = dividerMeshes.length ? meshBounds(dividerMeshes) : null;
  const openingInset = (dims.openW - dims.trayW) / 2;
  const dividerFits = !divider || divider.x1 - divider.x0 + 2 * projection < dims.openW;
  if (height <= 1e-4 || back - start <= leadIn || openingInset >= projection || !dividerFits) {
    const message=`Anti-tip guides need space above the ${gap} mm tray gap, room behind the front, and clearance beside the divider. Adjust guide dimensions, drawer or divider, or disable the guides.`;
    model.warnings.push(message);
    return false;
  }
  if (projection > openingInset + d.wall - 0.1)
    model.warnings.push('Anti-tip guides may intrude into the drawer card space. Reduce guide projection or adjust the drawer.');
  const engine = await drawerManifold(), M = engine.Manifold, wall = dims.housingWall;
  const [cols, rows] = d.housing === 'single' ? [d.columns, d.rows] : [1, 1];
  const overlap = Math.min(0.1, wall/3, d.housingRearWall/3);
  for (const housing of model.meshes.filter(mesh => mesh.role === 'housing')) {
    const bounds = meshBounds([housing]), solids = [];
    let union;
    try {
      solids.push(drawerMeshToSolid(engine, housing));
      for (let col = 0; col < cols; col++) for (let row = 0; row < rows; row++) {
        const left = bounds.x0 + wall + col*(dims.openW+wall);
        const z = bounds.z0 + wall + row*(dims.openH+wall) + bottom;
        for (const [x, side] of [[left, 1], [left + dims.openW, -1]]) {
          const profile = Array.from({length:9}, (_, i) => {
            const t = i/8;
            return [x + side*projection*t*t*(3-2*t), start+leadIn*t];
          });
          profile.push([x+side*projection,back+overlap],[x-side*overlap,back+overlap],[x-side*overlap,start]);
          const points = side === 1 ? profile : profile.reverse();
          const section = new engine.CrossSection([points]);
          let prism;
          try {
            prism = section.extrude(height + overlap);
            solids.push(prism.translate([0,0,z]));
          } finally {
            if (prism) prism.delete();
            section.delete();
          }
        }
      }
      union = M.union(solids);
      if (union.status() !== 'NoError' || union.isEmpty()) throw new Error('Could not build closed anti-tip guides for ' + housing.name + '.');
      drawerSolidToMesh(housing, union);
    } finally {
      if (union) union.delete();
      solids.forEach(solid => solid.delete());
    }
  }
  return true;
}
async function addDrawerGridfinity(model, d) {
  const engine = await drawerManifold(), M = engine.Manifold;
  for (const housing of model.meshes.filter(mesh => mesh.role === 'housing')) {
    const b = meshBounds([housing]), resources = [];
    const keep = solid => { resources.push(solid); return solid; };
    const ring = (cx, cy, width, radius, z) => {
      const points = [];
      for (const [sx, sy, start] of [[1,1,0],[-1,1,90],[-1,-1,180],[1,-1,270]]) {
        const x = cx + sx*(width/2-radius), y = cy + sy*(width/2-radius);
        for (let i=0; i<=8; i++) {
          const angle = (start+i*90/8)*Math.PI/180;
          points.push([x+radius*Math.cos(angle), y+radius*Math.sin(angle), z]);
        }
      }
      return points;
    };
    const profile = (cx, cy, layers) => {
      const rings = layers.map(([z,width,radius]) => ring(cx,cy,width,radius,z));
      const segments = rings.slice(1).map((points,i) => keep(M.hull(rings[i].concat(points))));
      return keep(M.union(segments));
    };
    try {
      let solid = keep(drawerMeshToSolid(engine, housing));
      const cols = Math.floor((b.x1-b.x0+1e-5)/42), rows = Math.floor((b.y1-b.y0+1e-5)/42);
      const x0 = (b.x0+b.x1-42*(cols-1))/2, y0 = (b.y0+b.y1-42*(rows-1))/2;
      const feet = [], sockets = [];
      for (let col=0; col<cols; col++) for (let row=0; row<rows; row++) {
        const x=x0+42*col, y=y0+42*row;
        if (d.gridfinityBottom) feet.push(profile(x,y,[
          [b.z0-4.75,35.6,0.8], [b.z0-3.95,37.2,1.6],
          [b.z0-2.15,37.2,1.6], [b.z0,41.5,3.75], [b.z0+0.05,41.5,3.75]
        ]));
        if (d.gridfinityTop) sockets.push(profile(x,y,[
          [b.z1+0.8,36.3,1.15], [b.z1+1.5,37.7,1.85],
          [b.z1+3.3,37.7,1.85], [b.z1+5.45,42,4], [b.z1+5.5,42,4]
        ]));
      }
      if (feet.length) solid = keep(M.union([solid,...feet]));
      if (sockets.length) {
        const plate = keep(keep(M.cube([b.x1-b.x0,b.y1-b.y0,5.5])).translate([b.x0,b.y0,b.z1-0.05]));
        solid = keep(keep(solid.add(plate)).subtract(keep(M.union(sockets))));
      }
      if (solid.status() !== 'NoError' || solid.isEmpty()) throw new Error('Could not build Gridfinity features for ' + housing.name + '.');
      drawerSolidToMesh(housing, solid);
    } finally {
      resources.reverse().forEach(solid => solid.delete());
    }
  }
}
function addDrawerLabelHolder(model,index,suffix,x0,z0,w,h,frontY,slotDepth,lipDepth,gap,overlap,lipWidth,front) {
  const lip=Number(lipWidth)||Math.min(1.2,w/4,h/4), key=`holder-${index}`, x1=x0+w, z1=z0+h;
  const backY=front?front.backY:frontY, faceY=front?frontY-0.05:backY-slotDepth-lipDepth-2*gap;
  const left=front?front.x0:x0-lip, right=front?front.x1:x1+lip, bottom=front?front.z0:z0-lip;
  const add=(name,a,b,c,d,e,f)=>drawerAddPart(model,drawerBox(key,`${name} ${suffix}`,1,a,b,c,d,e,f),1,'holder');
  add('Label holder left wall',left,faceY,z0,x0,backY+overlap,z1);
  add('Label holder right wall',x1,faceY,z0,right,backY+overlap,z1);
  add('Label holder lower stop',left,faceY,bottom,right,backY+overlap,z0);
  add('Label holder left lip',x0-0.2,faceY,z0,x0+lip,faceY+lipDepth,z1);
  add('Label holder right lip',x1-lip,faceY,z0,x1+0.2,faceY+lipDepth,z1);
  add('Label holder lower lip',x0,faceY,z0-0.2,x1,faceY+lipDepth,z0+lip);
}
function drawerPrintMesh(mesh) {
  if (mesh.role==='stop-peg') {
    const pos=new Float32Array(mesh.pos);
    for(let i=0;i<pos.length;i+=3){pos[i+1]=-pos[i+1];pos[i+2]=-pos[i+2];}
    return Object.assign({},mesh,{pos});
  }
  if (!['housing','divider','label'].includes(mesh.role)) return mesh;
  const pos=new Float32Array(mesh.pos);
  for(let i=0;i<pos.length;i+=3){const y=pos[i+1];pos[i+1]=pos[i+2];pos[i+2]=-y;}
  return Object.assign({},mesh,{pos});
}
function validateDrawerPrintability(model,d) {
  const p=d.printer, maxX=p.width-2*p.margin,maxY=p.depth-2*p.margin,maxZ=p.height;
  const limits=[maxX,maxY,maxZ];
  const printBounds=ms=>meshBounds(ms.map(drawerPrintMesh));
  const fits=ms=>{const b=printBounds(ms);return b.x1-b.x0<=maxX+1e-5&&b.y1-b.y0<=maxY+1e-5&&b.z1-b.z0<=maxZ+1e-5;};
  const groups=()=>{
    const map=new Map();
    model.meshes.forEach((m,i)=>{const k=m.assemblyKey||`piece-${i}`;if(!map.has(k))map.set(k,{name:m.assemblyName||m.name,meshes:[]});map.get(k).meshes.push(m);});
    return [...map.values()];
  };
  const oversized=groups().filter(g=>!fits(g.meshes));
  if(oversized.length&&p.mode==='split'){
    let splitPieces=0;
    for(const g of oversized){
      const bounds=printBounds(g.meshes),sizes=[bounds.x1-bounds.x0,bounds.y1-bounds.y0,bounds.z1-bounds.z0];
      const printAxis=sizes.map((v,i)=>v/limits[i]).reduce((best,v,i)=>v>sizes[best]/limits[best]?i:best,0);
      const candidates=g.meshes.filter(m=>['tray','housing','part'].includes(m.role)).sort((a,b)=>{
        const A=printBounds([a]),B=printBounds([b]);return (B[['x1','y1','z1'][printAxis]]-B[['x0','y0','z0'][printAxis]])-(A[['x1','y1','z1'][printAxis]]-A[['x0','y0','z0'][printAxis]]);
      });
      if(!candidates.length)throw new Error(`${g.name} exceeds the selected build volume and cannot be split without cutting a functional feature. Use a larger build volume, or set Parts too big for the printer to Warn me.`);
      const target=candidates[0], housing=target.role==='housing';
      if(d.stopEnabled && ['tray','housing'].includes(target.role)) throw new Error(`${target.name} contains drawer stop features and cannot be safely split. Use a larger build volume or disable drawer stops.`);
      if (housing && (d.jointEnabled || d.dowelEnabled)) throw new Error(`${target.name} contains ${d.jointEnabled?'screw joints':'dowel joints'} and cannot be safely split. Use a larger build volume or disable the joints.`);
      if (housing && (d.gridfinityTop || d.gridfinityBottom)) throw new Error(`${target.name} has Gridfinity features and cannot be safely split. Use a larger build volume, or set Parts too big for the printer to Warn me.`);
      if(d.magnetCount && ['tray','housing'].includes(target.role)) throw new Error(`${target.name} contains enclosed magnet pockets and cannot be safely split. Use a larger build volume or remove the magnets.`);
      const axis=housing?[0,2,1][printAxis]:printAxis, targetLimits=housing?[maxX,maxZ,maxY]:limits;
      if (target.role==='tray' && (d.perforation.floor!=='solid'||d.perforation.sides!=='solid')) throw new Error(`${target.name} is perforated and cannot be safely split. Use a larger build volume or solid patterns.`);
      if (target.role==='tray' && d.slotCount) throw new Error(`${target.name} has divider slots that cannot be safely split. Use a larger build volume or remove the slots.`);
      if (target.role==='tray' && g.meshes.length>1) throw new Error(`${target.name} has attached features that cannot be safely split. Use a larger build volume or remove those features.`);
      const pieces=splitDrawerMesh(target,targetLimits,oversized.length&&fits([target])?axis:null);
      model.meshes=model.meshes.flatMap(m=>m===target?pieces:[m]);
      splitPieces+=pieces.length;
    }
    model.parts=model.meshes.map(m=>({key:m.key,name:m.name,slot:m.slot,quantity:1,role:m.role}));
    model.info.assembly+=' Bond each pair of matching flat split faces with suitable adhesive. Split faces have zero designed gap; test the joint with the chosen material.';
    model.warnings.push(`Automatic splitting created ${splitPieces} pieces. Glue matching flat faces; physical strength has not been tested.`);
  }
  const stillOversized=groups().filter(g=>!fits(g.meshes)).map(g=>{const b=printBounds(g.meshes);return`${g.name} (${[b.x1-b.x0,b.y1-b.y0,b.z1-b.z0].map(r2).join(' x ')} mm)`;});
  if(stillOversized.length&&p.mode==='split') throw new Error(`Split pieces still exceed the selected build volume: ${stillOversized.join('; ')}.`);
  if(stillOversized.length) model.warnings.push(`Oversized for the selected printer (including ${p.margin} mm plate margins): ${stillOversized.join('; ')}.`);
  model.info.oversized=stillOversized;
}
function splitDrawerMesh(mesh,limits,forceAxis=null) {
  const pending=[{mesh,depth:0,forceAxis}], out=[];
  while(pending.length){
    const item=pending.pop(), b=meshBounds([item.mesh]), sizes=[b.x1-b.x0,b.y1-b.y0,b.z1-b.z0];
    if(item.forceAxis==null&&sizes.every((v,i)=>v<=limits[i]+1e-5)){out.push(item.mesh);continue;}
    if(item.depth>=8)throw new Error(`${mesh.name} needs more than eight cuts to fit; no safe split was generated.`);
    const axis=item.forceAxis==null?sizes.map((v,i)=>v/limits[i]).reduce((best,v,i)=>v>sizes[best]/limits[best]?i:best,0):item.forceAxis;
    if(mesh.role==='tray'&&axis===2)throw new Error(`${mesh.name} would need a cut through its usable tray opening to fit. Use a taller build volume, or set Parts too big for the printer to Warn me.`);
    const cut=[(b.x0+b.x1)/2,(b.y0+b.y1)/2,(b.z0+b.z1)/2][axis];
    const halves=splitDrawerMeshAt(item.mesh,axis,cut);
    if(!halves||halves.length!==2)throw new Error(`${mesh.name} could not be split into closed pieces.`);
    pending.push({mesh:halves[0],depth:item.depth+1,forceAxis:null},{mesh:halves[1],depth:item.depth+1,forceAxis:null});
  }
  return out.map((m,i)=>Object.assign(m,{key:`${mesh.key}-split-${i+1}`,name:`${mesh.name} (split ${i+1} of ${out.length})`,role:mesh.role}));
}
function splitDrawerMeshAt(mesh,axis,cut) {
  const segments=[], source=mesh.pos,indices=mesh.idx;
  const low=drawerWelder(mesh.key+'-a',mesh.name,mesh.slot),high=drawerWelder(mesh.key+'-b',mesh.name,mesh.slot);
  const get=i=>[source[i*3],source[i*3+1],source[i*3+2]];
  const key=p=>p.map(v=>Math.round(v*1e5)).join(',');
  const intersection=(a,b)=>{const t=(cut-a[axis])/(b[axis]-a[axis]),p=a.map((v,i)=>v+(b[i]-v)*t);p[axis]=cut;return p;};
  for(let i=0;i<indices.length;i+=3){
    const tri=[get(indices[i]),get(indices[i+1]),get(indices[i+2])],cross=[];
    for(let k=0;k<3;k++){
      const a=tri[k],b=tri[(k+1)%3];
      if((a[axis]<cut&&b[axis]>cut)||(a[axis]>cut&&b[axis]<cut)){
        const p=intersection(a,b);if(!cross.some(q=>key(q)===key(p)))cross.push(p);
      }
    }
    if(cross.length===2)segments.push(cross);
    const u=tri[1].map((v,j)=>v-tri[0][j]),v=tri[2].map((q,j)=>q-tri[0][j]);
    const normal=[u[1]*v[2]-u[2]*v[1],u[2]*v[0]-u[0]*v[2],u[0]*v[1]-u[1]*v[0]];
    for(const side of [-1,1]){
      const inside=p=>side<0?p[axis]<=cut+1e-7:p[axis]>=cut-1e-7;
      const poly=[];let prev=tri[tri.length-1],prevIn=inside(prev);
      for(const cur of tri){const curIn=inside(cur);if(curIn!==prevIn)poly.push(intersection(prev,cur));if(curIn)poly.push(cur);prev=cur;prevIn=curIn;}
      const clean=poly.filter((p,j)=>j===0||key(p)!==key(poly[j-1]));
      if(clean.length>2){const target=side<0?low:high;target.face(clean,normal);}
    }
  }
  if(!segments.length)return null;
  const adjacency=new Map(),coords=new Map(),add=(a,b)=>{
    const ka=key(a),kb=key(b);if(ka===kb)return;
    coords.set(ka,a);coords.set(kb,b);
    if(!adjacency.has(ka))adjacency.set(ka,new Set());if(!adjacency.has(kb))adjacency.set(kb,new Set());
    adjacency.get(ka).add(kb);adjacency.get(kb).add(ka);
  };
  for(const [a,b] of segments)add(a,b);
  if([...adjacency.values()].some(n=>n.size!==2))return null;
  const loops=[],used=new Set();
  for(const start of adjacency.keys())for(const first of adjacency.get(start)){
    const edge=[start,first].sort().join('|');if(used.has(edge))continue;
    const loop=[start];let previous=start,current=first;used.add(edge);
    for(let guard=0;guard<adjacency.size+2;guard++){
      if(current===start)break;
      loop.push(current);
      const next=[...adjacency.get(current)].find(k=>k!==previous);if(!next)return null;
      used.add([current,next].sort().join('|'));previous=current;current=next;
    }
    if(current!==start||loop.length<3)return null;
    loops.push(loop.map(k=>coords.get(k)));
  }
  if(loops.length!==1)return null;
  // The cut plane closes each piece. Tray cross-sections are concave but have no enclosed holes.
  for(const loop of loops){
    const uv=loop.map(p=>new THREE.Vector2(p[(axis+1)%3],p[(axis+2)%3]));
    const tris=THREE.ShapeUtils.triangulateShape(uv,[]);
    for(const tri of tris){
      const face=tri.map(i=>loop[i]);
      const n=[0,0,0];n[axis]=1;low.face(face,n);n[axis]=-1;high.face(face,n);
    }
  }
  const a=low.mesh(),b=high.mesh();
  if(!drawerMeshIsClosed(a)||!drawerMeshIsClosed(b))return null;
  return[a,b];
}
function drawerMeshIsClosed(mesh) {
  const edges=new Map(),ix=mesh.idx;
  for(let i=0;i<ix.length;i+=3)for(const [a,b] of [[ix[i],ix[i+1]],[ix[i+1],ix[i+2]],[ix[i+2],ix[i]]]){
    const k=a<b?`${a}:${b}`:`${b}:${a}`;edges.set(k,(edges.get(k)||0)+1);
  }
  return edges.size>0&&[...edges.values()].every(n=>n===2);
}
function drawerPartIndex(key) {
  return key.match(/^(?:drawer|front|holder|handle|label|divider|card-preview|stop-peg)-(\d+)(?:-|$)/)?.[1]
    ?? key.match(/^(?:magnet|cavity)-preview-(\d+)-drawer-/)?.[1];
}
function drawerPreviewMeshes(model,d,settings = null) {
  const all=model.meshes.concat(model.previewMeshes || []);
  return all.map(mesh=>{
    const partIndex=drawerPartIndex(mesh.key);
    if(!partIndex) return mesh;
    const index=Number(partIndex)-1;
    const placement=previewPlacement(model,d,index,settings);
    let y=d.pullOut-placement.opening, z=0;
    if(mesh.role==='divider') { y+=placement.dividerDepth-placement.defaults.dividerDepth;z=placement.dividerLift; }
    if(mesh.role==='card-preview') { y+=placement.cardDepth-placement.defaults.cardDepth;z=placement.cardLift; }
    return positionPreviewMesh(mesh,y,z);
  });
}
function drawerExportGroups(model) {
  const groups=new Map();
  model.meshes.forEach((m,i)=>{const key=m.assemblyKey||`piece-${i}`;if(!groups.has(key))groups.set(key,{key,name:m.assemblyName||m.name,meshes:[]});groups.get(key).meshes.push(m);});
  return [...groups.values()];
}
async function drawerTrimFrontWall(mesh,width,height,wall) {
  const engine=await drawerManifold();
  if(!drawerMeshIsClosed(mesh)) throw new Error(`${mesh.name} is not a closed mesh.`);
  const solid=new engine.Manifold(new engine.Mesh({numProp:3,vertProperties:mesh.pos,triVerts:mesh.idx}));
  const box=engine.Manifold.cube([width+2,wall+1,height+2]);
  const cutter=box.translate([-1,-1,-1]);
  let trimmed;
  try {
    if(solid.status()!=='NoError') throw new Error(`${mesh.name} cannot be trimmed: ${solid.status()}.`);
    trimmed=solid.subtract(cutter);
    if(trimmed.status()!=='NoError') throw new Error(`${mesh.name} front-wall trim failed: ${trimmed.status()}.`);
    const result=trimmed.getMesh();
    const output=Object.assign({},mesh,{pos:new Float32Array(result.vertProperties),idx:new Uint32Array(result.triVerts)});
    if(!drawerMeshIsClosed(output)) throw new Error(`${mesh.name} front-wall trim is not a closed mesh.`);
    return output;
  } finally {
    if(trimmed) trimmed.delete();
    cutter.delete(); box.delete(); solid.delete();
  }
}
async function drawerFuseGroup(group) {
  const body=group.meshes.filter(m=>['tray','front','holder'].includes(m.role));
  if(body.length<2) return group;
  const engine=await drawerManifold(), solids=[];
  let fused, components=[];
  try {
    for(const mesh of body) {
      if(!drawerMeshIsClosed(mesh)) throw new Error(`${mesh.name} is not a closed mesh.`);
      const input=new engine.Mesh({numProp:3,vertProperties:mesh.pos,triVerts:mesh.idx});
      const solid=new engine.Manifold(input);
      solids.push(solid);
      if(solid.status()!=='NoError') throw new Error(`${mesh.name} cannot be used in a solid union: ${solid.status()}.`);
    }
    fused=engine.Manifold.union(solids);
    if(fused.status()!=='NoError') throw new Error(`Solid union failed: ${fused.status()}.`);
    components=fused.decompose();
    if(components.filter(s=>s.volume()>0).length!==1) throw new Error(`${group.name} contains disconnected body pieces.`);
    const result=fused.getMesh(), first=body[0];
    const mesh=Object.assign({},first,{name:group.name+' body',pos:new Float32Array(result.vertProperties),idx:new Uint32Array(result.triVerts)});
    if(!drawerMeshIsClosed(mesh)) throw new Error(`${group.name} union is not a closed mesh.`);
    return Object.assign({},group,{meshes:[mesh,...group.meshes.filter(m=>!body.includes(m))]});
  } finally {
    components.forEach(s=>s.delete());
    if(fused) fused.delete();
    solids.forEach(s=>s.delete());
  }
}
function drawerViewLines() {
  if(PREFS.view==='2d' && VIEW_DOC && VIEW_DOC.kind!=='drawers') throw new Error('Select an assembly or drawer view before exporting a 2D drawer projection.');
  if(PREFS.view==='2d') return VIEW_MESHES.filter(m=>layerVisible(previewLayerKey(m))).map(m=>{
    const b=meshBounds([m]); return {name:m.name,points:[[b.x0,b.z0],[b.x1,b.z0],[b.x1,b.z1],[b.x0,b.z1]]};
  });
  if(!V3.camera) throw new Error('The current 3D view is not available.');
  const camera=viewCamera(), lines=[];
  for(const m of VIEW_MESHES) {
    if(!layerVisible(previewLayerKey(m))) continue;
    const vertices=[],p=m.pos;
    for(let i=0;i<p.length;i+=3){const v=new THREE.Vector3(p[i],p[i+1],p[i+2]).project(camera);vertices.push(v);}
    for(let i=0;i<m.idx.length;i+=3) {
      const points=[vertices[m.idx[i]],vertices[m.idx[i+1]],vertices[m.idx[i+2]]];
      if(points.some(v=>!Number.isFinite(v.x)||!Number.isFinite(v.y)||v.z< -1||v.z>1)) continue;
      lines.push({name:m.name,points:points.map(v=>[v.x,v.y])});
    }
  }
  return lines;
}
function drawerViewVector(fmt) {
  const lines=drawerViewLines();
  if(!lines.length) throw new Error('Nothing is visible in the current view.');
  if(fmt==='dxf') {
    const out=['0','SECTION','2','ENTITIES'];
    for(const line of lines) {
      const layer=line.name.replace(/[^A-Za-z0-9_-]+/g,'_').toUpperCase().slice(0,31)||'PART';
      out.push('0','POLYLINE','8',layer,'66','1','70','1');
      for(const [x,y] of line.points) out.push('0','VERTEX','8',layer,'10',f6(x),'20',f6(y),'30','0');
      out.push('0','SEQEND','8',layer);
    }
    out.push('0','ENDSEC','0','EOF'); return out.join('\n')+'\n';
  }
  let x0=Infinity,x1=-Infinity,y0=Infinity,y1=-Infinity;
  for(const line of lines) for(const [x,y] of line.points) {x0=Math.min(x0,x);x1=Math.max(x1,x);y0=Math.min(y0,y);y1=Math.max(y1,y);}
  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="${f6(x0)} ${f6(-y1)} ${f6(x1-x0)} ${f6(y1-y0)}"><g fill="none" stroke="black" stroke-width="${f6(Math.max(x1-x0,y1-y0)/1000)}">${lines.map(l=>`<polygon points="${l.points.map(p=>`${f6(p[0])},${f6(-p[1])}`).join(' ')}"/>`).join('')}</g></svg>`;
}
async function drawerViewPNG(transparent = false) {
  if(PREFS.view!=='2d') { if(!V3.renderer) throw new Error('The current 3D view is not available.'); return pngImage(MODEL,L.name,transparent); }
  const svg=$('#view2d').cloneNode(true); svg.setAttribute('xmlns','http://www.w3.org/2000/svg');
  const image=new Image(), url=URL.createObjectURL(new Blob([new XMLSerializer().serializeToString(svg)],{type:'image/svg+xml'}));
  try {
    await new Promise((resolve,reject)=>{image.onload=resolve;image.onerror=()=>reject(new Error('Could not render the current 2D view.'));image.src=url;});
    const canvas=document.createElement('canvas'), viewBox=svg.viewBox.baseVal;
    canvas.width=1600; canvas.height=Math.max(1,Math.round(1600*viewBox.height/viewBox.width));
    canvas.getContext('2d').drawImage(image,0,0,canvas.width,canvas.height);
    const blob=await new Promise(resolve=>canvas.toBlob(resolve,'image/png'));
    if(!blob) throw new Error('Could not create the PNG image.'); return blob;
  } finally { URL.revokeObjectURL(url); }
}
async function exportDrawers(fmt='3mfasm',scope='all',transparent=false) {
  if(pendingBuild||building||!MODEL||MODEL.kind!=='drawers') await runBuild();
  if(pendingBuild){flash('Wait for the drawer preview to finish building before exporting.');return null;}
  if(!MODEL||!MODEL.meshes.length){flash(BUILD_ERR||'Nothing to export');return null;}
  if(BUILD_ERR){flash(BUILD_ERR);return null;}
  const base=safeFile(L.name||'Card drawer system');
  if(['svg','dxf','png'].includes(fmt)) {
    if(scope!=='all') throw new Error('View exports require Entire system; show or hide parts in the preview first.');
    const blob=fmt==='png'?await drawerViewPNG(transparent):new Blob([drawerViewVector(fmt)],{type:fmt==='svg'?'image/svg+xml':'application/dxf'});
    const file={name:`${base}.${fmt}`,blob}; download(file.name,file.blob); flash('Exported '+file.name); return file;
  }
  let groups=drawerExportGroups(MODEL);
  if(scope!=='all' && scope!=='separate') groups=groups.filter(g=>g.key===scope);
  if(!groups.length) throw new Error('The selected part is no longer available.');
  const bed={w:L.drawers.printer.width,h:L.drawers.printer.depth};
  const create=async (chosen,name)=>{
    const fused=await Promise.all(chosen.map(drawerFuseGroup));
    for(const group of fused) validatePrintableMeshes(group.meshes);
    const objects=fused.map(o=>Object.assign({},o,{meshes:o.meshes.map(m=>{
      const printable=drawerPrintMesh(m);
      return ['bambu','3mfasm','3mf','obj','amf'].includes(fmt)?repairExactDegeneracies(printable):printable;
    })}));
    const placements=packPlates(objects.map(o=>{const b=meshBounds(o.meshes);return{w:b.x1-b.x0,h:b.y1-b.y0};}),bed,2,L.drawers.printer.margin);
    objects.forEach((o,i)=>Object.assign(o,placements[i]));
    if(fmt==='bambu' || fmt==='3mfasm') {
      if(fmt==='bambu') return {name:name+'.3mf',blob:await bambuProject(objects,{bedSize:bed,name,colors:PREFS.colors3mf!==false,thumb:scope==='all'?await snapshotPNG():null})};
      return {name:name+'.3mf',blob:await standardAssembly3MF(objects,{bedSize:bed,name})};
    }
    const meshes=objects.flatMap(o=>{
      const b=meshBounds(o.meshes),dx=o.x-(b.x0+b.x1)/2+o.plate*bed.w*1.2,dy=o.y-(b.y0+b.y1)/2,dz=-b.z0;
      return o.meshes.map(m=>{const pos=['3mf','obj','amf'].includes(fmt)?new Float64Array(m.pos):new Float32Array(m.pos);for(let i=0;i<pos.length;i+=3){pos[i]+=dx;pos[i+1]+=dy;pos[i+2]+=dz;}return Object.assign({},m,{pos});});
    });
    if(fmt==='3mf') return {name:name+'.3mf',blob:await standard3MF(meshes,{bed:PREFS.bed,name})};
    if(fmt==='stl') return {name:name+'.stl',blob:new Blob([stlBinary(meshes,name)],{type:'model/stl'})};
    if(fmt==='stlcolors') return {name:name+' (STL per color).zip',blob:await makeZip(meshesBySlot(meshes).map(g=>({name:`${name} - slot ${g.slot}.stl`,data:stlBinary(g.meshes,name)})))};
    if(fmt==='obj') return {name:name+' (OBJ).zip',blob:await makeZip(objFiles(meshes,name))};
    if(fmt==='amf') return {name:name+'.amf',blob:new Blob([amfXML(meshes,name)],{type:'application/x-amf'})};
    throw new Error('Unsupported drawer export format.');
  };
  let file;
  if(scope==='separate') {
    const files=[];
    for(let i=0;i<groups.length;i++) {const result=await create([groups[i]],`${base} - ${i+1} ${safeFile(groups[i].name)}`);files.push({name:result.name,data:new Uint8Array(await result.blob.arrayBuffer())});}
    file={name:base+' (separate parts).zip',blob:await makeZip(files)};
  } else file=await create(groups,scope==='all'?base:`${base} - ${safeFile(groups[0].name)}`);
  download(file.name,file.blob);flash('Exported '+file.name);return file;
}
