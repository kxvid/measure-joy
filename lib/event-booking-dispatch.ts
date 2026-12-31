/** Pure scheduling/dispatch core. No provider credentials or I/O here. */
export type Purpose = "confirmation" | "balance_reminder" | "balance_charge" | "camera_hold" | "hold_placed";
export type BookingSchedule = {
  id: string;
  state: "approved" | "signed" | "paid" | "expired" | "cancelled" | "reschedule_review";
  eventDate: string;
  balanceDate: string;
  balanceReminderDate: string | null;
  holdDate: string;
  balanceCents: number;
  holdCents: number;
  paidDate: string;
};
export type Intent = { bookingId: string; purpose: Purpose; due: string; amount?: number };
export type Outcome = "confirmed" | "declined" | "indeterminate";
export type PaymentResult = {
  status: "succeeded" | "requires_capture" | "requires_action" | "requires_payment_method" | "processing" | "canceled";
  amount: number;
  currency: string;
  live: boolean;
  bookingId: string;
  purpose: "balance_charge" | "camera_hold";
  captureBefore?: number;
  providerId: string;
};
export type Result = { outcome: Outcome; providerId?: string; holdNotice?: boolean };
export function dueIntents(booking: BookingSchedule, today: string, authorizedHold=false): Intent[] {
  if(booking.state!=="paid") return [];
  const intent=(purpose:Purpose,due:string,amount?:number):Intent=>({bookingId:booking.id,purpose,due,...(amount===undefined?{}:{amount})});
  const due:Intent[]=[];
  if(today>=booking.paidDate)due.push(intent("confirmation",booking.paidDate));
  if(booking.balanceCents>0 && booking.paidDate>booking.balanceDate) return due;
  const reminderDate=booking.balanceReminderDate && booking.paidDate>booking.balanceReminderDate ? booking.paidDate : booking.balanceReminderDate;
  // A late reminder/charge/hold requires manual reconciliation; never shift the
  // customer's promised dates or charge after cancellation/rescheduling.
  if(booking.balanceCents>0&&today===reminderDate)due.push(intent("balance_reminder",today));
  if(booking.balanceCents>0&&today===booking.balanceDate)due.push(intent("balance_charge",today,booking.balanceCents));
  if(today===booking.holdDate) {
    due.push(intent("camera_hold",today,booking.holdCents));
    if (authorizedHold) due.push(intent("hold_placed",today));
  }
  return due;
}
export const dispatchKey=(intent:Intent)=>`mj-event-test:${intent.bookingId}:${intent.purpose}`;

export interface DispatchLedger {
  /** Atomic single claim. An existing started/declined/unknown/confirmed key is never reissued. */
  claim(intent:Intent):Promise<boolean>;
  /** Persist provider readback and enqueue hold notice in the same transaction, if confirmed. */
  finish(intent:Intent,result:Result):Promise<void>;
}
export interface SandboxAdapters {
  sendTestNotice(intent:Intent,key:string):Promise<{accepted:boolean;providerId:string;test:boolean}>;
  testPayment(intent:Intent,key:string):Promise<PaymentResult>;
}
function verifiedPayment(intent:Intent,result:PaymentResult,nowMs:number):Result{
  if(result.live||result.amount!==intent.amount||result.currency!=="usd"||result.bookingId!==intent.bookingId||
      result.purpose!==intent.purpose||!result.providerId)return {outcome:"indeterminate"};
  if(intent.purpose==="balance_charge"&&result.status==="succeeded")return {outcome:"confirmed",providerId:result.providerId};
  if(intent.purpose==="camera_hold"&&result.status==="requires_capture"&&Number.isFinite(result.captureBefore)&&result.captureBefore!*1000>nowMs)
    return {outcome:"confirmed",providerId:result.providerId,holdNotice:true};
  if(["requires_action","requires_payment_method","canceled"].includes(result.status))return {outcome:"declined",providerId:result.providerId};
  return {outcome:"indeterminate",providerId:result.providerId};
}
export async function dispatchOnce(intent:Intent,ledger:DispatchLedger,adapters:SandboxAdapters,nowMs=Date.now()) {
  if(!await ledger.claim(intent))return "already_claimed";
  let result:Result;
  try{
    const key=dispatchKey(intent);
    if(intent.purpose==="balance_charge"||intent.purpose==="camera_hold")result=verifiedPayment(intent,await adapters.testPayment(intent,key),nowMs);
    else{
      const notice=await adapters.sendTestNotice(intent,key);
      result=notice.test&&notice.accepted&&notice.providerId?{outcome:"confirmed",providerId:notice.providerId}:{outcome:"indeterminate"};
    }
  }catch{result={outcome:"indeterminate"};}
  // If persistence fails after a provider call, the durable 'started' claim
  // remains. Never auto-retry the charge; inspect provider using stable key.
  await ledger.finish(intent,result);
  return result.outcome;
}
