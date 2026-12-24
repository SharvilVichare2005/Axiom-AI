const dayMs = 86400000;

export function dateAt(start:string, offset:number) {
  if (!/^[1-9]\d{3}-\d{2}-\d{2}$/.test(start)) return "";
  const time = Date.parse(start+"T00:00:00Z")+offset*dayMs;
  if (!Number.isInteger(offset) || !Number.isFinite(time) || Math.abs(time)>8640000000000000) return "";
  const iso = new Date(time).toISOString();
  return iso.length===24 ? iso.slice(0,10) : "";
}

export function interest(amount:number, rate:number, period:string, due:string, paid:string, fixed365=false) {
  const days = Math.max(0,(Date.parse(paid)-Date.parse(due))/dayMs);
  let units = 0;
  let remaining = days;
  let cursor = Date.parse(due)+dayMs;
  const parts:string[] = [];
  while (remaining>0 && rate>0) {
    const date = new Date(cursor);
    const year = date.getUTCFullYear();
    const month = date.getUTCMonth();
    let count = remaining;
    let length = 1;
    if (period==="monthly" || period==="yearly") {
      const first = period==="monthly" ? month : 0;
      const next = Date.UTC(year,period==="monthly" ? month+1 : 12,1);
      count = Math.min(remaining,(next-cursor)/dayMs);
      length = period==="yearly" && fixed365 ? 365 : (next-Date.UTC(year,first,1))/dayMs;
    }
    if (parts.length<8) parts.push(date.toISOString().slice(0,10)+" · "+count+"/"+length);
    else if (parts.length===8) parts.push("…");
    units += count/length;
    remaining-=count;
    cursor+=count*dayMs;
  }
  return {days,charge:Math.round(amount*rate*units)/100,parts,units};
}

type Payment = {date:string; amount:number};

export function paymentSchedule(amount:number, rate:number, period:string, due:string,
  through:string, payments:Payment[], fixed365=false) {
  let balance = Math.round(amount*100);
  let cursor = due;
  let days = 0;
  let accrued = 0;
  const rows = [];
  const parts:string[] = [];
  const events = payments.filter(entry=>entry.date<=through);
  if (events.at(-1)?.date!==through) events.push({date:through,amount:0});
  for (const entry of events) {
    if (balance<=0) break;
    const span = interest(balance/100,rate,period,cursor,entry.date,fixed365);
    const opening = balance/100;
    const previous = Math.round(accrued);
    accrued += opening*rate*span.units;
    days += span.days;
    parts.push(...span.parts);
    balance = Math.max(0,balance-Math.round(entry.amount*100));
    rows.push({...entry,opening,days:span.days,remaining:balance/100,
      charge:(Math.round(accrued)-previous)/100});
    if (entry.date>cursor) cursor=entry.date;
  }
  return {days,charge:Math.round(accrued)/100,parts,rows,remaining:balance/100};
}
