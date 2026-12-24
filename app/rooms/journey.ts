import type {Question} from './registry';

// Blood's way through the heart: the guided tour's eight steps and the quiz built on the same route.

/** Parts lit at each tour step. */
export const JOURNEY:(string|null)[]=['right-atrium','tricuspid-valve','right-ventricle','pulmonary-artery',null,'left-atrium','left-ventricle','aorta'];

/** Every stop in order; wrong options are nearby places people really mix up. */
export const QUIZ:Question[]=[
 {at:'right-atrium',answer:'tricuspid-valve',options:['mitral-valve','tricuspid-valve','aortic-valve']},
 {at:'tricuspid-valve',answer:'right-ventricle',options:['right-ventricle','left-ventricle','left-atrium']},
 {at:'right-ventricle',answer:'pulmonary-valve',options:['aortic-valve','mitral-valve','pulmonary-valve']},
 {at:'pulmonary-valve',answer:'pulmonary-artery',options:['aorta','pulmonary-artery','pulmonary-veins']},
 {at:'pulmonary-artery',answer:'pulmonary-veins',options:['pulmonary-veins','superior-vena-cava','aorta']},
 {at:'pulmonary-veins',answer:'left-atrium',options:['right-atrium','left-ventricle','left-atrium']},
 {at:'left-atrium',answer:'mitral-valve',options:['tricuspid-valve','mitral-valve','pulmonary-valve']},
 {at:'mitral-valve',answer:'left-ventricle',options:['left-ventricle','right-ventricle','aorta']},
 {at:'left-ventricle',answer:'aortic-valve',options:['pulmonary-valve','mitral-valve','aortic-valve']},
 {at:'aortic-valve',answer:'aorta',options:['pulmonary-artery','aorta','inferior-vena-cava']},
];
