"use client";
import { useState, type FormEvent } from "react";
import { eventRates, dollars } from "@/lib/camera-rates";
export function BookingAdminTest(){
  const [result,setResult]=useState<{path:string;token:string;bookingId:string;expiresAt:string}>();
  const [busy,setBusy]=useState(false);
  const [error,setError]=useState("");
  async function create(e:FormEvent<HTMLFormElement>){
    e.preventDefault();setBusy(true);setError("");setResult(undefined);
    const form=new FormData(e.currentTarget);
    try{
      const resp=await fetch("/api/admin/event-booking-test",{method:"POST",headers:{"Content-Type":"application/json"},body:JSON.stringify({
        eventDate:form.get("event"),clientLabel:form.get("clientLabel"),phone:form.get("phone"),venue:form.get("venue"),startTime:form.get("startTime"),countContact:form.get("countContact"),package:form.get("package"),extraHours:Number(form.get("hours")),extraCameras:Number(form.get("cameras")),
        prints:form.get("prints")==="on",waiver:form.get("waiver")==="on",approvedTravelCents:Number(form.get("travel"))
      })});
      const data=await resp.json().catch(()=>null);
      if(!resp.ok||!data)throw new Error(data?.error??"Test quote could not be created.");
      setResult(data);
    }catch(e){setError(e instanceof Error?e.message:"Test quote failed.");}
    finally{setBusy(false);}
  }
  return <div className="max-w-lg p-5 space-y-5">
    <h1 className="text-2xl font-semibold">Approve synthetic event quote</h1>
    <p>This is a sandbox. Confirm the fictional date and extras. The invitation is not delivered to anyone; no live reservations or payment operations exist.</p>
    {error&&<p role="alert">{error}</p>}
    <form onSubmit={create} className="grid gap-4">
      <label className="grid gap-1">Future event date<input name="event" required type="date" className="border p-3 rounded"/></label>
      <label className="grid gap-1">Synthetic client name<input name="clientLabel" required defaultValue="Example Client" className="border p-3 rounded"/></label>
      <label className="grid gap-1">Synthetic phone<input name="phone" required defaultValue="555-0100" className="border p-3 rounded"/></label>
      <label className="grid gap-1">Venue and address (fictional)<input name="venue" required defaultValue="Example Event Hall, Test City" className="border p-3 rounded"/></label>
      <label className="grid gap-1">Event start time (Pacific)<input name="startTime" type="time" required defaultValue="17:00" className="border p-3 rounded"/></label>
      <label className="grid gap-1">Camera count contact<input name="countContact" required defaultValue="Example Host" className="border p-3 rounded"/></label>
      <label className="grid gap-1">Package<select name="package" className="border p-3 rounded">{Object.entries(eventRates).map(([key,rate])=><option key={key} value={key}>{rate.label} · {dollars(rate.price)}</option>)}</select></label>
      <label className="grid gap-1">Extra hours<input name="hours" type="number" min={0} max={24} defaultValue={0} required className="border p-3 rounded"/></label>
      <label className="grid gap-1">Extra cameras<input name="cameras" type="number" min={0} max={100} defaultValue={0} required className="border p-3 rounded"/></label>
      <label><input name="prints" type="checkbox"/> Add prints (not for packages with print station)</label>
      <label><input name="waiver" type="checkbox"/> Add damage waiver</label>
      <label className="grid gap-1">Approved travel fee in cents<input name="travel" type="number" min={0} max={1000000} defaultValue={0} required className="border p-3 rounded"/></label>
      <button className="button button-dark" disabled={busy}>Approve and create test quote</button>
    </form>
    {result&&<section className="border p-3 rounded space-y-3"><h2>Test quote created</h2>
      <p>Booking ID: {result.bookingId}. Expires {result.expiresAt}. Paste this token in the test booking page. Keep it private.</p>
      <input aria-label="Test quote token" value={result.token} readOnly className="w-full border p-3 rounded"/>
      <a className="underline" href={result.path}>Open test booking</a></section>}
  </div>;
}
