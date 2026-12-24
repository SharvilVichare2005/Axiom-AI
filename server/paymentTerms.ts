const symbols: Record<string,string> = {"₹":"INR","RS":"INR","RS.":"INR","€":"EUR","£":"GBP","US$":"USD"};
function unique<T>(items:T[]) {
  return new Set(items).size === 1 ? items[0] : undefined;
}

export function paymentTerms(source:string) {
  const text = source.replace(/\s+/g," ");
  const quotes = new Set<string>();
  function cite(match:RegExpMatchArray) {
    const pos = match.index!;
    quotes.add(text.slice(Math.max(0,pos-42),pos+match[0].length+50));
  }
  const invoiceDates:string[] = [];
  const paidDates:string[] = [];
  const receiptDates:string[] = [];
  const months = "jan feb mar apr may jun jul aug sep oct nov dec".split(" ");
  function parseDate(raw:string) {
    const [a,b,c] = raw.toLowerCase().replace(",","").split(/[-/.\s]/);
    let year = Number(c), month = Number(b), day = Number(a);
    if (/^[a-z]/.test(a)) {
      month = months.indexOf(a.slice(0,3))+1;
      day = Number(b);
    } else if (a.length===4) {
      year = Number(a);
      day = Number(c);
    } else if (Number.isNaN(month)) {
      month = months.indexOf(b.slice(0,3))+1;
    } else if (day<=12 && day!==month) return undefined;
    if (year<1000 || !month || !day) return undefined;
    const iso = new Date(Date.UTC(year,month-1,day)).toISOString().slice(0,10);
    if (iso!==[year,String(month).padStart(2,"0"),String(day).padStart(2,"0")].join("-")) return undefined;
    return iso;
  }
  for (const match of text.matchAll(/\b(invoice\s+(?:date|dated|issued(?:\s+on)?)|date of invoice|paid on|payment made on|actual payment date|receipt date|date of receipt|invoice received on)\s*[:\-]?\s*(\d{4}[-/.]\d{1,2}[-/.]\d{1,2}|\d{1,2}[-/.\s](?:\d{1,2}|[a-z]{3,9})[-/.\s]\d{4}|[a-z]{3,9} \d{1,2},? \d{4})\b/gi)) {
    cite(match);
    const iso = parseDate(match[2]);
    if (!iso) continue;
    if (/paid on|payment made on|actual payment date/i.test(match[1])) {
      if (!/\b(?:if|unless|not|partially|to be)\s+$/i.test(text.slice(0,match.index))) paidDates.push(iso);
      continue;
    }
    const dates = /receipt|received/i.test(match[1]) ? receiptDates : invoiceDates;
    dates.push(iso);
  }
  const datePattern = String.raw`\d{4}[-/.]\d{1,2}[-/.]\d{1,2}|\d{1,2}[-/.\s](?:\d{1,2}|[a-z]{3,9})[-/.\s]\d{4}|[a-z]{3,9} \d{1,2},? \d{4}`;
  const afterAmount = new RegExp("^(?:\\s*[-,:]?\\s*(?:was\\s+)?(?:paid|received|credited|settled)?\\s*(?:on|dated)?\\s*)("+datePattern+")\\b","i");
  const beforeAmount = new RegExp("("+datePattern+")\\s*[-,:]?\\s*(?:paid|received|credited|payment received|payment of|payment)?\\s*[:\\-]?\\s*$","i");
  const payments:{date:string;amount:number;currency:string;source:string}[] = [];
  let paymentWarning = false;
  const amounts:number[] = [];
  const currencies:string[] = [];
  for (const m of text.matchAll(/(?:\b(?:USD|INR|EUR|GBP|CAD|AUD|AED|SGD|JPY|CHF|Rs\.?)|US\$|[₹€£$])\s*([\d,]+(?:\.\d+)?)(?:\s*(crores?|lakhs?|million|billion|thousand)\b)?/gi)) {
    const prefix = text.slice(Math.max(0,m.index!-90),m.index);
    const code = m[0].split(/[\d\s]/)[0].toUpperCase();
    const factors:Record<string,number> = {crore:1e7,lakh:1e5,million:1e6,billion:1e9,thousand:1e3};
    const value = Number(m[1].replaceAll(",",""))*(factors[m[2]?.toLowerCase().replace(/s$/,"")] ?? 1);
    if (!Number.isFinite(value) || value<=0) continue;
    const currency = code==="$" ? "" : symbols[code] ?? code;
    const suffix = text.slice(m.index!+m[0].length,m.index!+m[0].length+75);
    const left = beforeAmount.exec(prefix);
    const right = afterAmount.exec(suffix);
    const leading = left ? prefix.slice(0,left.index) : prefix;
    const marker = /\b(?:paid|received|credited|settled|partial payment|payment made|payment received|payment of)(?:\s+(?:of|on|dated))?\s*[:\-]?\s*$/i.exec(leading);
    const ledgerRow = left && /(?:payment history|payments received|payment ledger|payment date amount)\b/i.test(text.slice(Math.max(0,m.index!-1200),m.index));
    const recorded = ledgerRow || marker || (left && /\b(paid|received|credited)\b/i.test(left[0])) ||
      (right && /\b(paid|received|credited|settled)\b/i.test(right[0]));
    if (recorded && (left || right)) {
      const context = marker ? leading.slice(0,marker.index) : leading;
      if (/\b(?:if|unless|not|to be|shall be|will be|must be|interest)\s*$/i.test(context)) continue;
      const date = parseDate((left ?? right)![1]);
      if (!date) paymentWarning = true;
      else {
        const source = (marker?.[0] ?? "")+(left?.[0] ?? "")+m[0]+(left ? "" : right?.[0] ?? "");
        payments.push({date,amount:value,currency,source});
      }
      continue;
    }
    if (!/\b(?:fees?|pay|payable|payment|invoice|price|consideration|amount|contract value|total|cost|charges?)\b[^.;!?]{0,70}$/i.test(prefix)) continue;
    if (/\b(?:penalty|damages|cap|late fee|interest|escrow|deposit)\b[^.;]*$/i.test(prefix)) continue;
    amounts.push(value);
    currencies.push(code==="$" ? "" : symbols[code] ?? code);
    cite(m);
  }
  const split = /\b50\s*%\s*(?:on|upon|at|in)[^.;]{1,70}50\s*%\s*(?:on|upon|at|in)\b/i.exec(text);
  if (split) cite(split);
  const total = unique(amounts);
  const amount = split && total ? total/2 : total;
  const windows:number[] = [];
  const origins:string[] = [];
  let businessDays = false;
  for (const m of text.matchAll(/\b(?:invoices?|payable|payment|pay|due|net)\b[^.;!?%]{0,62}?\b(?:within\s+|net\s*|in\s+|after\s+)?(?:\w+\s+\()?(\d{1,4})\)?\s*(calendar |business |working )?days?\b(?:\s+(?:from|of|after)\s+(?:the )?(invoice date|date of invoice|receipt|delivery|signing|date of receipt))?|\bnet\s*(\d{1,3})\b/gi)) {
    if (/notice|termination|renewal|cure|breach/i.test(m[0])) continue;
    cite(m);
    if (/business|working/i.test(m[0])) businessDays = true;
    windows.push(Number(m[1] ?? m[4]));
    origins.push(m[3]?.toLowerCase() ?? "payment period starts");
  }
  const rates:number[] = [];
  const periods:string[] = [];
  function recordRate(match:RegExpMatchArray) {
    cite(match);
    rates.push(Number(match[1] ?? 0));
    const unit = match[2];
    if (unit) periods.push(/month|p\.?m/i.test(unit) ? "monthly" : /day|daily/i.test(unit) ? "daily" : "yearly");
  }
  for (const m of text.matchAll(/\b(?:no\s+(?:late[- ]payment\s+|late\s+)?(?:interest|fees?\s+or\s+interest)|interest\s+(?:shall\s+)?(?:not\s+apply|free))\b|\b(?:interest|late (?:payment )?(?:fee|charge)s?)\b[^.;%\d]{0,45}(\d+(?:\.\d+)?)\s*%\s*(?:per\s+|a\s+|\/\s*)?(month(?:ly)?|annum|year(?:ly)?|annual(?:ly)?|p\.?[am]\.?|day|daily)\b/gi)) {
    recordRate(m);
  }
  for (const m of text.matchAll(/\b(\d+(?:\.\d+)?)\s*%\s*(annual(?:ly)?|yearly|monthly|daily|per annum|per month|per year|per day)\s+(?:late[- ]payment\s+)?interest\b/gi)) {
    recordRate(m);
  }
  const period = unique(periods);
  const rate = periods.length && !period ? undefined : unique(rates);
  payments.sort((a,b)=>a.date.localeCompare(b.date));
  return {payments,paymentWarning,amount, currency:unique(currencies), due:businessDays ? undefined : unique(windows), rate, period,
    origin:unique(origins), splitTotal:split ? total : undefined,
    paidDate:payments.at(-1)?.date ?? unique(paidDates), invoiceDate:unique(invoiceDates), receiptDate:unique(receiptDates),
    fixed365:/\b365[- ]day (?:year|basis)\b/i.test(text),
    businessDays,
    quotes:[...quotes].slice(0,12)};
}
