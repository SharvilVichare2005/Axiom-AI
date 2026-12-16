export function Orb({welcome=false}:{welcome?:boolean}) {
  const gradient=welcome?"welcome-silk":"silk";
  return <svg className="mc-orb" width="104" height="104" viewBox="-52 -52 104 104" aria-hidden="true">
    <defs><linearGradient id={gradient} x1="0" y1="0" x2="1" y2="0.85">
      <stop stopColor={welcome?"#fdd59b":"#b18842"}/><stop offset=".34" stopColor="#3bbca4"/><stop offset=".68" stopColor={welcome?"#53b498":"#076752"}/><stop offset="1" stopColor={welcome?"#f8e6b2":"#0e3833"}/>
    </linearGradient></defs>
    {Array.from({length:56},(_,i)=><ellipse key={i} rx={28+5*Math.cos(i*Math.PI/14)} ry="43" cx="3" transform={"rotate("+i*360/56+")"} fill="none" stroke={"url(#"+gradient+")"} strokeWidth=".82" opacity=".72"/>)}
    <path fill={welcome?"#e6c89a":"#14624e"} d="M0 -16Q2 -2 15 0Q2 2 0 16Q-2 2 -15 0Q-2 -2 0 -16"/>
  </svg>;
}
