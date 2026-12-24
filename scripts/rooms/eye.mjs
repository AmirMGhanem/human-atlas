// The right eye (HRA / Visible Human female, CC BY 4.0). Room space: eyeball ≈ 2 units across, front of the eye = +z.
import {filter,merge,source,write} from './lib.mjs';
const s=source('hra'),[lo,hi]=s.bounds(['VH_F_sclera_R']),C=lo.map((v,i)=>(v+hi[i])/2),S=2/(hi[1]-lo[1]);
const R=(...ids)=>merge(ids.map(i=>s.read(i,C,S)));
const groups={
 sclera:R('VH_F_sclera_R'),cornea:R('VH_F_cornea_R'),iris:R('VH_F_iris_R'),lens:R('VH_F_lens_R'),
 'ciliary-body':R('VH_F_ciliary_body_R','VH_F_ciliary_muscle_R','VH_F_ciliary_processes_R'),zonules:R('VH_F_suspensory_ligament_of_lens_R'),
 aqueous:R('VH_F_aqueous_humor_R'),vitreous:R('VH_F_vitreous_humor_R'),choroid:R('VH_F_optic_choroid_R'),
 retina:R('VH_F_retina_R','VH_F_ora_serrata_of_retina_R'),macula:R('VH_F_macula_lutea_R'),'optic-disc':R('VH_F_optic_disc_R'),
 'optic-nerve':R('VH_F_right_optic_nerve'),
 'retinal-vessels':R('VH_F_central_retinal_artery_R','VH_F_central_retinal_vein_R'),
 'ciliary-arteries':R('VH_F_long_posterior_ciliary_artery_R'),
};
// The six muscles that turn the eye come from BodyParts3D (CC BY 4.0), fitted to this eyeball by its sclera.
const b=source('bp3d'),[bl,bh]=b.bounds(['FJ1368']),BC=bl.map((v,i)=>(v+bh[i])/2),BS=2/(bh[1]-bl[1]);
groups.muscles=merge(['FJ1374','FJ1346','FJ1355','FJ1359','FJ1373','FJ1345'].map(i=>b.read(i,BC,BS)));
groups['optic-nerve']=filter(groups['optic-nerve'],c=>c[2]>-2.7);
groups.muscles=filter(groups.muscles,c=>c[2]>-2.7);
groups['retinal-vessels']=filter(groups['retinal-vessels'],c=>c[2]>-2.4);
await write('eye',groups,{source:'HRA + BodyParts3D'});
