const HOLD=25000;
function cents(n:number){if(!Number.isSafeInteger(n)||n<0)throw Error("Invalid amount");return n;}
function days(date:string){
  if(!/^\d{4}-\d{2}-\d{2}$/.test(date))throw Error("Invalid date");
  const d=new Date(date+"T00:00:00Z");
  if(!Number.isFinite(+d)||d.toISOString().slice(0,10)!==date)throw Error("Invalid date");
  return +d/86400000;
}
export type CameraItem={camera:string;kind:"missing"|"normal_wear"|"accidental"|"other_damage";repairCents?:number};
export function cameraSettlement(input:CameraItem[],cameraCount:number,waiver:boolean){
  if(!Number.isSafeInteger(cameraCount)||cameraCount<1||input.length>cameraCount||typeof waiver!=="boolean")throw Error("Invalid camera count");
  const seen=new Set<string>();
  const items=input.map(i=>{
    if(!i.camera.trim()||seen.has(i.camera)||!["missing","normal_wear","accidental","other_damage"].includes(i.kind))throw Error("Invalid camera item");
    seen.add(i.camera);
    const repair=i.repairCents===undefined?HOLD:cents(i.repairCents);
    const charge=i.kind==="missing"?HOLD:i.kind==="normal_wear"||(i.kind==="accidental"&&waiver)?0:Math.min(repair,HOLD);
    return {camera:i.camera,cents:charge};
  });
  const totalCents=items.reduce((sum,i)=>sum+i.cents,0);
  return {items,totalCents,holdCents:Math.min(totalCents,HOLD),additionalCents:Math.max(0,totalCents-HOLD)};
}
export function lateGalleryRefund(input:{eventDate:string;asOfDate:string;deliveredDate?:string;contractDepositCents:number;alreadyRefundedCents:number}){
  const asOf=days(input.asOfDate),event=days(input.eventDate),delivered=input.deliveredDate?days(input.deliveredDate):asOf;
  if(delivered>asOf||delivered<event)throw Error("Invalid delivery date");
  return Math.max(0,Math.min(cents(input.contractDepositCents),Math.max(0,delivered-event-1)*5000)-cents(input.alreadyRefundedCents));
}
export function cancellationRefund(input:{eventDate:string;cancelDate:string;contractDepositCents:number;paidCents:number;alreadyRefundedCents:number;providerCancelled:boolean}){
  const remainingDays=days(input.eventDate)-days(input.cancelDate);
  const deposit=cents(input.contractDepositCents),paid=cents(input.paidCents);
  const retained=input.providerCancelled||remainingDays>=30?0:remainingDays>=14?Math.ceil(deposit/2):deposit;
  return Math.max(0,paid-Math.min(paid,retained)-cents(input.alreadyRefundedCents));
}
export function holdOperation(hold:{mode:"authorization"|"refundable_payment";status:string;captureBefore?:number},liability:number,nowSeconds:number){
  const held=Math.min(cents(liability),HOLD),additionalCents=Math.max(0,liability-HOLD);
  if(hold.mode==="authorization"){
    if(hold.status!=="requires_capture"||!Number.isFinite(hold.captureBefore)||hold.captureBefore!<=nowSeconds)throw Error("Authorization must be reconciled");
    return {action:held?"capture" as const:"cancel" as const,cents:held,additionalCents};
  }
  if(hold.status!=="succeeded")throw Error("Refundable payment must be verified");
  return {action:"refund" as const,cents:HOLD-held,additionalCents};
}
export function planRefunds(payments:{id:string;paidCents:number;refundedCents:number}[],amount:number){
  let remaining=cents(amount);
  const seen=new Set<string>();
  const plan=[];
  for(const p of payments){
    if(!p.id||seen.has(p.id)||cents(p.refundedCents)>cents(p.paidCents))throw Error("Invalid payment record");
    seen.add(p.id);
    const value=Math.min(remaining,p.paidCents-p.refundedCents);
    if(value)plan.push({id:p.id,cents:value});
    remaining-=value;
  }
  if(remaining)throw Error("Insufficient refundable payments");
  return plan;
}
export function canCollectFallback(result:{unsupportedConfirmed:boolean;status:string;amountReceived:number;amountCapturable:number;live:boolean}){
  return result.unsupportedConfirmed===true&&result.live===false&&result.status==="canceled"&&result.amountReceived===0&&result.amountCapturable===0;
}

// Choose the earlier deadline. UTC arithmetic guarantees no later than the
// agreed business-day window across DST; a five-minute safety margin precedes expiry.
export function holdReleaseDeadline(countedAt:string,captureBefore?:number){
  const counted=new Date(countedAt);
  if(!Number.isFinite(+counted))throw Error("Invalid camera count time");
  const weekday=new Intl.DateTimeFormat("en-US",{timeZone:"America/Los_Angeles",weekday:"short"});
  const limit=new Date(+counted);
  for(let elapsed=0;elapsed<3;){
    limit.setUTCDate(limit.getUTCDate()+1);
    if(!["Sat","Sun"].includes(weekday.format(limit)))elapsed++;
  }
  const deadline=captureBefore===undefined?+limit:Math.min(+limit,captureBefore*1000-300000);
  if(!Number.isFinite(deadline))throw Error("Invalid capture deadline");
  return new Date(deadline).toISOString();
}

export type SettlementAction={kind:"capture"|"cancel"|"refund"|"charge"|"notice";id:string;cents:number;text?:string};
export type SettlementPlan={bookingId:string;key:string;ledgerCount:number;actions:SettlementAction[]};
export type SettlementReceipt={id:string;kind:SettlementAction["kind"];cents:number;live:boolean;confirmed:boolean};
export async function executeSettlement(plan:SettlementPlan,ledger:{
  claim():Promise<boolean>;finish(outcome:"confirmed"|"indeterminate",receipts:SettlementReceipt[]):Promise<void>;
},adapter:(action:SettlementAction,key:string)=>Promise<SettlementReceipt>){
  if(!await ledger.claim())return "already_claimed";
  const receipts:SettlementReceipt[]=[];
  let outcome:"confirmed"|"indeterminate"="confirmed";
  try{
    for(const [index,action] of plan.actions.entries()){
      const receipt=await adapter(action,`mj-event-test:${plan.bookingId}:${plan.key}:${index}`);
      if(receipt.live||!receipt.confirmed||!receipt.id||receipt.kind!==action.kind||receipt.cents!==action.cents)throw Error("Settlement receipt not verified");
      receipts.push(receipt);
    }
  }catch{outcome="indeterminate";}
  await ledger.finish(outcome,receipts);
  return outcome;
}
