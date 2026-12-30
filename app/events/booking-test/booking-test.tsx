"use client";
import { useState, type FormEvent } from "react";
import { dollars, eventRates, type EventRate } from "@/lib/camera-rates";

type Quote = {package:EventRate; eventDate:string; totalCents:number;depositCents:number;balanceCents:number;holdCents:number;balanceDate:string;holdDate:string};
type Review = {quote:Quote;terms:string[];version:string};
const endpoint="/api/event-booking-test";
async function post(input:object){
  const response=await fetch(endpoint,{method:"POST",headers:{"Content-Type":"application/json"},body:JSON.stringify(input),cache:"no-store"});
  const data=await response.json().catch(()=>null);
  if(!response.ok||!data)throw new Error(data?.error??"Could not access test booking.");
  return data;
}
export function BookingTest(){
  const [token,setToken]=useState("");
  const [review,setReview]=useState<Review>();
  const [busy,setBusy]=useState(false);
  const [error,setError]=useState("");
  async function view(e:FormEvent<HTMLFormElement>){
    e.preventDefault();setBusy(true);setError("");
    try{setReview(await post({action:"view",token}));}catch(e){setError(e instanceof Error?e.message:"Could not load quote.");}finally{setBusy(false);}
  }
  async function sign(e:FormEvent<HTMLFormElement>){
    e.preventDefault();if(!review)return;setBusy(true);setError("");
    const data=new FormData(e.currentTarget);
    try{
      const r=await post({action:"sign",token,printedName:data.get("name"),signature:data.get("signature"),signedDate:data.get("date"),
        agreed:data.get("agree")==="on",cardConsent:data.get("card")==="on",version:review.version});
      window.location.assign(r.checkout);
    }catch(e){setError(e instanceof Error?e.message:"Could not start checkout.");setBusy(false);}
  }
  return <main className="mx-auto max-w-2xl p-5 sm:p-10 space-y-6">
    <h1 className="text-3xl font-semibold">Event booking sandbox</h1>
    <p role="note" className="border p-3">Test only. Use synthetic names and Stripe test cards. Real booking, reminders and balance or hold charges are disabled. A checkout return is not proof of payment.</p>
    {error&&<p role="alert">{error}</p>}
    {!review?<form onSubmit={view} className="grid gap-3">
      <label htmlFor="quote-token">Test quote token</label>
      <input id="quote-token" required className="border p-3 rounded min-h-12" value={token} onChange={e=>setToken(e.target.value)} autoComplete="off" spellCheck={false}/>
      <button disabled={busy} className="button button-dark">Review quote</button>
    </form>:<>
      <dl className="grid grid-cols-2 gap-3 border rounded p-4">
        <dt>Package</dt><dd>{eventRates[review.quote.package].label}</dd>
        <dt>Event date</dt><dd>{review.quote.eventDate}</dd>
        <dt>Total</dt><dd>{dollars(review.quote.totalCents/100)}</dd>
        <dt>Deposit</dt><dd>{dollars(review.quote.depositCents/100)}</dd>
        <dt>Balance (due {review.quote.balanceDate})</dt><dd>{dollars(review.quote.balanceCents/100)}</dd>
        <dt>Separate hold ({review.quote.holdDate})</dt><dd>{dollars(review.quote.holdCents/100)}</dd>
      </dl>
      <section className="space-y-3"><h2 className="text-xl font-semibold">Rental agreement</h2>
        {review.terms.map(term=><p key={term}>{term}</p>)}
      </section>
      <form onSubmit={sign} className="grid gap-4">
        <label className="grid gap-1">Printed full name<input name="name" maxLength={120} required className="border p-3 rounded min-h-12" autoComplete="off"/></label>
        <label className="grid gap-1">Typed electronic signature<input name="signature" maxLength={120} required className="border p-3 rounded min-h-12" autoComplete="off"/></label>
        <label className="grid gap-1">Date signed<input name="date" type="date" required className="border p-3 rounded min-h-12"/></label>
        <label className="flex items-start gap-3"><input type="checkbox" name="agree" required className="mt-1"/>I agree to the rental agreement; my signature and deposit payment signify acceptance.</label>
        <label className="flex items-start gap-3"><input type="checkbox" name="card" required className="mt-1"/>I authorize the saved-card balance and refundable hold described above.</label>
        <button disabled={busy} className="button button-dark">Continue to test deposit</button>
      </form>
    </>}
  </main>;
}
