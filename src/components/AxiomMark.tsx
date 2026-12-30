import {useId} from "react"
import "./AxiomMark.css"

export function AxiomMark({size=36}:{size?:number}){
 const id="contour"+useId().replace(/:/g,"")
 const path="M8 84 46 15Q50 7 54 15L92 84H69L50 47 30 84H8"
 return <svg className="ax-seal" width={size} height={size} viewBox="0 0 100 100" aria-hidden="true" fill="none" strokeWidth="8" strokeLinecap="round" strokeLinejoin="round">
  <defs><linearGradient id={id} x2=".85" y2=".65"><stop stopColor="#99621a"/><stop offset=".35" stopColor="#ffdf9b"/><stop offset=".7" stopColor="#bd883c"/><stop offset="1" stopColor="#ffe6ab"/></linearGradient></defs>
  <path d={path} stroke="#338f79"/>
  <path className="ax-contour" d={path} pathLength="100" stroke={`url(#${id})`}/>
 </svg>
}

export function ContourWelcome(){
 return <div className="login-reveal contour-welcome" aria-hidden="true"><AxiomMark size={138}/><span>Axiom <sup>AI</sup></span></div>
}
