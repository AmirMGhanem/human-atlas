import {Fragment, useState, type ReactNode} from 'react';
import {useT} from '../i18n';
import {reportCard} from '../links';
import {saidIn, sourceOf, type Said, type SetIntro, type StructureText} from '../study/texts';
import {haptic} from './haptics';
import './study.css';
import './texts.css';

/** Where a text comes from, and that AI helped to write it, with the way to report a mistake. `about` is the English name
 *  of what the text is about, filled in on the support form. */
export function TextNote({sources,about}:{sources?:readonly string[];about:string}){
 const t=useT();
 return (
  <div className="tx-note">
   {!!sources?.length&&<p className="mc-note"><span>{t('text.sources')}:</span> <bdi lang="en">{sources.map((s,i)=>{const {name,url}=sourceOf(s);return <Fragment key={s}>{i>0&&' · '}{url?<a href={url} target="_blank" rel="noopener noreferrer">{name}</a>:name}</Fragment>;})}</bdi></p>}
   <p className="mc-note">{t('card.reviewNote')} <a className="mc-report" href={reportCard(about)} target="_blank" rel="noopener noreferrer">{t('card.report')}</a></p>
  </div>
 );
}

/** The two short blocks after a description: the one thing to keep in mind, and something worth knowing. */
export function Point({kind,said,children}:{kind:'remember'|'know';said:Said;children?:ReactNode}){
 const t=useT();
 return <div className={`tx-point is-${kind}`}><div className="tx-top"><h4>{t(`text.${kind}`)}</h4>{children}</div><p {...saidIn(said)}>{said.text}</p></div>;
}

const More=({open,onToggle}:{open:boolean;onToggle:()=>void})=>{
 const t=useT();
 return <button type="button" className="tx-more" aria-expanded={open} onClick={()=>{onToggle();haptic.light();}}>{t(open?'text.less':'text.more')}</button>;
};

/** What a structure is, in the info drawer. `brief`: a few lines at first, because a muscle's card follows on a small
 *  screen. Give it a key per structure. */
export function AboutText({text,brief}:{text:StructureText;brief:boolean}){
 const t=useT(),[open,setOpen]=useState(false),short=brief&&!open;
 return (
  <section className="tx">
   <h3 className="id-h">{t('drawer.about')}</h3>
   <p className={`id-text${short?' is-brief':''}`} {...saidIn(text.about)}>{text.about.text}</p>
   {!short&&<><Point kind="remember" said={text.remember}/>{text.know&&<Point kind="know" said={text.know}/>}</>}
   {brief&&<More open={open} onToggle={()=>setOpen(v=>!v)}/>}
  </section>
 );
}

/** On a flashcard's answer: what to remember, and behind the button beside it the rest, closed until asked for, so the
 *  muscle's facts and the grades keep their place. Give it a key per card. */
export function CardText({text,name}:{text:StructureText;name:string}){
 const [open,setOpen]=useState(false);
 return (
  <div className="tx">
   <Point kind="remember" said={text.remember}><More open={open} onToggle={()=>setOpen(v=>!v)}/></Point>
   {open&&<><p className="id-text" {...saidIn(text.about)}>{text.about.text}</p>{text.know&&<Point kind="know" said={text.know}/>}<TextNote sources={text.sources} about={name}/></>}
  </div>
 );
}

/** The introduction on a set's page. */
export function Intro({intro,name}:{intro:SetIntro;name:string}){
 const [open,setOpen]=useState(false);
 return (
  <div className="tx tx-intro">
   <p className={`sy-desc${open?'':' is-brief'}`} {...saidIn(intro.intro)}>{intro.intro.text}</p>
   {open&&<TextNote sources={intro.sources} about={name}/>}
   <More open={open} onToggle={()=>setOpen(v=>!v)}/>
  </div>
 );
}
