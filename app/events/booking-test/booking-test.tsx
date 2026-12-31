"use client";
import { useState, type FormEvent } from "react";
import { dollars, eventRates, type EventRate } from "@/lib/camera-rates";

type Quote = {clientLabel?:string;phone?:string;venue?:string;startTime?:string;countContact?:string;extraHours?:number;package:EventRate; eventDate:string; totalCents:number;depositCents:number;balanceCents:number;holdCents:number;balanceDate:string;balanceReminderDate:string|null;holdDate:string};
type Review = {quote:Quote;terms:string[];version:string};
type Demo = Review & {today:string};
const endpoint="/api/event-booking-test";
async function post(input:object){
  const response=await fetch(endpoint,{method:"POST",headers:{"Content-Type":"application/json"},body:JSON.stringify(input),cache:"no-store"});
  const data=await response.json().catch(()=>null);
  if(!response.ok||!data)throw new Error(data?.error??"Could not access test booking.");
  return data;
}
export function BookingTest({demo}:{demo?:Demo}={}){
  const [token,setToken]=useState("");
  const [review,setReview]=useState<Review|undefined>(demo);
  const [demoPaid,setDemoPaid]=useState(false);
  const [demoOptOut,setDemoOptOut]=useState(false);
  const [busy,setBusy]=useState(false);
  const [error,setError]=useState("");
  async function view(e:FormEvent<HTMLFormElement>){
    e.preventDefault();setBusy(true);setError("");
    try{setReview(await post({action:"view",token}));}catch(e){setError(e instanceof Error?e.message:"Could not load quote.");}finally{setBusy(false);}
  }
  async function sign(e:FormEvent<HTMLFormElement>){
    e.preventDefault();if(!review)return;setBusy(true);setError("");
    const data=new FormData(e.currentTarget);
    if(demo){
      if(data.get("name")!=="Example Client"||data.get("signature")!=="Example Client"||data.get("date")!==demo.today||data.get("agree")!=="on"||data.get("card")!=="on"){setError("Use the sample name, today’s date and both confirmations.");setBusy(false);return;}
      setDemoOptOut(data.get("optout")==="on");setDemoPaid(true);setBusy(false);return;
    }
    try{
      const r=await post({action:"sign",token,printedName:data.get("name"),signature:data.get("signature"),signedDate:data.get("date"),
        agreed:data.get("agree")==="on",cardConsent:data.get("card")==="on",photoOptOut:data.get("optout")==="on",version:review.version});
      window.location.assign(r.checkout);
    }catch(e){setError(e instanceof Error?e.message:"Could not start checkout.");setBusy(false);}
  }
  return <main className="mx-auto max-w-2xl p-5 sm:p-10 space-y-6">
    <h1 className="text-3xl font-semibold">{demo?"Review event booking":"Event booking sandbox"}</h1>
    <p role="note" className="border p-3">{demo?"Fictional walkthrough only. Nothing is stored, sent or charged. Use the prefilled example details.":"Test only. Use synthetic names and Stripe test cards. Real booking, reminders and balance or hold charges are disabled. A checkout return is not proof of payment."}</p>
    {error&&<p role="alert">{error}</p>}
    {demoPaid&&demo?<section className="space-y-4 border rounded p-4" aria-live="polite"><h2 className="text-xl font-semibold">Simulated booking confirmed</h2><p>In the real flow, confirmation follows verified payment and includes the signed agreement.</p><p>Sample payment: {dollars(demo.quote.depositCents/100)}. Balance reminder: {demo.quote.balanceReminderDate}. Balance charge: {demo.quote.balanceDate}. Separate hold: {demo.quote.holdDate}.</p><details><summary className="cursor-pointer font-medium">Preview signed confirmation copy</summary><div className="mt-3 space-y-3"><p>Example Client · signed {demo.today}. Photo-use opt out: {demoOptOut?"Yes":"No"}. Agreement version {demo.version}.</p>{demo.terms.map(term=><p key={term}>{term}</p>)}</div></details><button className="button button-dark" onClick={()=>setDemoPaid(false)}>Review agreement again</button></section>:!review?<form onSubmit={view} className="grid gap-3">
      <label htmlFor="quote-token">Test quote token</label>
      <input id="quote-token" required className="border p-3 rounded min-h-12" value={token} onChange={e=>setToken(e.target.value)} autoComplete="off" spellCheck={false}/>
      <button disabled={busy} className="button button-dark">Review quote</button>
    </form>:<>
      <dl className="grid grid-cols-2 gap-3 border rounded p-4">
        <dt>Package</dt><dd>{eventRates[review.quote.package].label}</dd>
        <dt>Event date</dt><dd>{review.quote.eventDate}</dd>
        {review.quote.venue&&<><dt>Client</dt><dd>{review.quote.clientLabel}</dd><dt>Phone</dt><dd>{review.quote.phone}</dd><dt>Venue</dt><dd>{review.quote.venue}</dd><dt>Starts</dt><dd>{review.quote.startTime} PT · {eventRates[review.quote.package].hours+(review.quote.extraHours??0)} hours</dd><dt>Camera count contact</dt><dd>{review.quote.countContact}</dd></>}
        <dt>Total</dt><dd>{dollars(review.quote.totalCents/100)}</dd>
        <dt>{review.quote.balanceCents?"Deposit":"Payment in full"}</dt><dd>{dollars(review.quote.depositCents/100)}</dd>
        <dt>Balance {review.quote.balanceCents?`(due ${review.quote.balanceDate})`:"(none)"}</dt><dd>{dollars(review.quote.balanceCents/100)}</dd>
        <dt>Separate hold ({review.quote.holdDate})</dt><dd>{dollars(review.quote.holdCents/100)}</dd>
      </dl>
      <section className="space-y-3"><h2 className="text-xl font-semibold">Rental agreement</h2>
        {review.terms.map(term=><p key={term}>{term}</p>)}
      </section>
      <form onSubmit={sign} className="grid gap-4">
        <label className="grid gap-1">Printed full name<input name="name" defaultValue={demo?"Example Client":undefined} readOnly={!!demo} maxLength={120} required className="border p-3 rounded min-h-12" autoComplete="off"/></label>
        <label className="grid gap-1">Typed electronic signature<input name="signature" placeholder={demo?"Type Example Client":undefined} maxLength={120} required className="border p-3 rounded min-h-12" autoComplete="off"/></label>
        <label className="grid gap-1">Date signed<input name="date" type="date" defaultValue={demo?.today} required className="border p-3 rounded min-h-12"/></label>
        <label className="flex items-start gap-3"><input type="checkbox" name="agree" required className="mt-1"/>I agree to the rental agreement; my signature and initial payment signify acceptance.</label>
        <label className="flex items-start gap-3"><input type="checkbox" name="card" required className="mt-1"/>I authorize the saved-card balance (if any), refundable hold or fallback payment, and itemized camera charges described above.</label>
        <label className="flex items-start gap-3"><input type="checkbox" name="optout" className="mt-1"/>I opt out of promotional use of event photos.</label>
        <button disabled={busy} className="button button-dark">{demo?"Simulate initial payment":"Continue to test payment"}</button>
      </form>
    </>}
  </main>;
}
