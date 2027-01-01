import { useEffect, useRef, useState } from "react";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { supabase } from "@/integrations/supabase/client";
import { distanceMeters, historyWindow, nearestPoint } from "./location-rules";
import type { LiveLocation } from "./location-sharing";
import type * as LT from "leaflet";
const button="rounded-md border border-border px-3 py-2 text-xs disabled:opacity-50";
const input="w-full rounded-md border border-input bg-muted px-3 py-2 text-sm";
type Point={id:string;lat:number;lng:number;accuracy:number|null;recorded_at:string};
export function HistoryLookup({friend,label}:{friend:string;label:string}) {
  const [time,setTime]=useState(""),[points,setPoints]=useState<Point[]>([]),[selected,setSelected]=useState<Point>(),[message,setMessage]=useState(""),[busy,setBusy]=useState(false);
  async function lookup(e:React.FormEvent){e.preventDefault();setBusy(true);setPoints([]);setSelected(undefined);setMessage("");try{
    const window=historyWindow(time);
    const {data,error}=await supabase.from("location_history").select("id,lat,lng,accuracy,recorded_at").eq("user_id",friend).gte("recorded_at",window.start).lte("recorded_at",window.end).order("recorded_at").order("id").limit(200);
    if(error)throw new Error("Couldn't load history.");
    const rows=data??[];setPoints(rows);setSelected(nearestPoint(rows,window.target));
    if(!rows.length)setMessage("No shared recording within 5 minutes of that time. History may be off, paused, or unavailable.");
  }catch(e){setMessage(e instanceof Error?e.message:"Couldn't load history.");}finally{setBusy(false);}}
  return <section className="space-y-3 border-t border-border px-4 py-3">
    <h4 className="text-sm font-semibold">Location history · {label}</h4>
    <p className="text-xs text-muted-foreground">Last 7 days, only with their consent. Choose a time in your device's timezone. This shows the nearest recorded point, not a guaranteed exact location at that minute.</p>
    <form onSubmit={lookup} className="space-y-2"><input aria-label={`History date and time for ${label}`} className={input} type="datetime-local" required value={time} onChange={e=>setTime(e.target.value)}/><button className={button} disabled={busy}>Look up location</button></form>
    {message&&<p role="status" className="text-xs text-muted-foreground">{message}</p>}
    {selected&&<><p className="mono text-xs">Recorded {new Date(selected.recorded_at).toLocaleString()} · ±{Math.round(selected.accuracy??0)} m</p><HistoryMap points={points} selected={selected}/><a className="text-xs text-primary" target="_blank" rel="noreferrer" href={`https://www.google.com/maps?q=${selected.lat},${selected.lng}`}>Open recorded location ↗</a><input type="range" aria-label={`History timeline for ${label}`} min={0} max={Math.max(0,points.length-1)} value={points.findIndex(p=>p.id===selected.id)} onChange={e=>setSelected(points[Number(e.target.value)])}/></>}
  </section>;
}
function HistoryMap({points,selected}:{points:Point[];selected:Point}) {
  const el=useRef<HTMLDivElement>(null);
  useEffect(()=>{let dead=false;let map:LT.Map|undefined;
    void (async()=>{const L=await import("leaflet");await import("leaflet/dist/leaflet.css");if(dead||!el.current)return;
      map=L.map(el.current).setView([selected.lat,selected.lng],16);
      L.tileLayer("https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png",{maxZoom:19,attribution:"© OpenStreetMap"}).addTo(map);
      const line=points.map(p=>[p.lat,p.lng] as [number,number]);L.polyline(line,{color:"#c6f432"}).addTo(map);if(line.length>1)map.fitBounds(line,{padding:[20,20],maxZoom:17});
      L.circleMarker([selected.lat,selected.lng],{color:"#c6f432",radius:9}).bindTooltip("Selected recorded point").addTo(map);
    })();return()=>{dead=true;map?.remove();};
  },[points,selected]);
  return <div ref={el} className="h-64 rounded-md border border-border" aria-label="Recorded location path"/>;
}
export function SafetyFeatures({uid,current,locations,names}:{uid:string;current:LiveLocation|undefined;locations:Record<string,LiveLocation>;names:Record<string,string>}) {
  const cache=useQueryClient();const [name,setName]=useState(""),[message,setMessage]=useState(""),[busy,setBusy]=useState(false),[notices,setNotices]=useState<string[]>([]);
  const places=useQuery({queryKey:["places",uid],queryFn:async()=>{const {data,error}=await supabase.from("saved_places").select("*").eq("user_id",uid).order("id").limit(100);if(error)throw error;return data??[];}});
  const alerts=useQuery({queryKey:["alerts",uid],queryFn:async()=>{const {data,error}=await supabase.from("safety_alerts").select("*").order("created_at",{ascending:false}).order("id").limit(30);if(error)throw error;return data??[];},refetchInterval:5000});
  const occupancy=useRef<Record<string,boolean>>({});
  useEffect(()=>{const additions:string[]=[];
    for(const p of places.data??[])for(const l of Object.values(locations)){
      if(l.user_id===uid||Date.now()-new Date(l.updated_at).getTime()>60000)continue;
      const key=`${p.id}:${l.user_id}`,inside=distanceMeters(p,l)<=p.radius_m;
      const previous=occupancy.current[key];if(previous!==undefined&&previous!==inside)additions.push(`@${names[l.user_id]??"Friend"} ${inside?"arrived near":"left"} ${p.name}`);
      occupancy.current[key]=inside;
    }
    if(additions.length)setNotices(old=>[...additions,...old].slice(0,10));
  },[locations,places.data,names,uid]);
  const fresh=current&&Date.now()-new Date(current.updated_at).getTime()<60000;
  async function send(kind:"check_in"|"sos") {
    if(!fresh||!current){setMessage("Allow location and wait for a fresh GPS fix first.");return;}
    if(kind==="sos"&&!confirm("Send SOS with your current location to accepted friends? This does not contact emergency services."))return;
    setBusy(true);const {error}=await supabase.from("safety_alerts").insert({user_id:uid,kind,lat:current.lat,lng:current.lng});setBusy(false);
    setMessage(error?"Couldn't send alert.":"Alert saved. Accepted friends will see it when they open the app.");if(!error)await cache.invalidateQueries({queryKey:["alerts",uid]});
  }
  async function save(e:React.FormEvent) {e.preventDefault();if(!fresh||!current){setMessage("Wait for a fresh GPS fix before saving a place.");return;}setBusy(true);
    const {error}=await supabase.from("saved_places").insert({user_id:uid,name:name.trim(),lat:current.lat,lng:current.lng,radius_m:200});setBusy(false);setMessage(error?"Couldn't save place.":"Place saved with a 200 m radius.");if(!error){setName("");await cache.invalidateQueries({queryKey:["places",uid]});}}
  return <section className="space-y-3 rounded-md border border-border bg-card p-4">
    <h2 className="font-semibold">Check in & saved places</h2>
    <div className="flex gap-2"><button className={button} disabled={busy||!fresh} onClick={()=>void send("check_in")}>I'm safe · Check in</button><button className={button+" text-destructive"} disabled={busy||!fresh} onClick={()=>void send("sos")}>Send SOS</button></div>
    <p className="text-xs text-muted-foreground">In-app alerts only, not emergency services or background push notifications. Sending an alert shares its location even while paused.</p>
    <form className="space-y-2" onSubmit={save}><input className={input} aria-label="Saved place name" placeholder="Home, college… save my current spot" maxLength={60} required value={name} onChange={e=>setName(e.target.value)}/><button className={button} disabled={busy||!fresh}>Save current place</button></form>
    <p className="text-xs text-muted-foreground">Arrival/leave notices appear while this screen is open, using friends' recent shared positions. Saved places are private to you.</p>
    {(places.data??[]).map(p=><div key={p.id} className="flex items-center justify-between text-xs"><span>{p.name} · {p.radius_m} m</span><button className={button} onClick={async()=>{const {error}=await supabase.from("saved_places").delete().eq("id",p.id);if(error)setMessage("Couldn't remove place.");else await cache.invalidateQueries({queryKey:["places",uid]});}}>Delete place</button></div>)}
    {(places.isError||alerts.isError)&&<p className="text-xs text-destructive">Couldn't load places or alerts. Refresh and try again.</p>}
    {message&&<p role="status" className="text-xs text-primary">{message}</p>}
    {notices.map((n,i)=><p key={`${n}:${i}`} className="text-xs text-primary">{n}</p>)}
    <h3 className="text-xs uppercase tracking-widest text-muted-foreground">Recent friend alerts</h3>
    {(alerts.data??[]).map(a=><div key={a.id} className="border-t border-border py-2 text-xs"><strong>{a.user_id===uid?"You":`@${names[a.user_id]??"Friend"}`} · {a.kind==="sos"?"SOS":"Checked in safe"}</strong><p>{new Date(a.created_at).toLocaleString()}</p><a href={`https://www.google.com/maps?q=${a.lat},${a.lng}`} target="_blank" rel="noreferrer" className="text-primary">See alert location ↗</a></div>)}
  </section>;
}
