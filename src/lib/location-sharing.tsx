import { useEffect, useRef, useState } from "react";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { supabase } from "@/integrations/supabase/client";
import { isPaused, LOCATION_NOTIFICATION } from "./location-rules";
import type { BackgroundGeolocationPlugin } from "@capacitor-community/background-geolocation";
export type LiveLocation = { user_id: string; lat: number; lng: number; accuracy: number | null; updated_at: string; speed: number | null; battery: number | null };
export function useLocationSharing(uid: string, enabled: boolean) {
  const cache=useQueryClient();
  const settings=useQuery({ queryKey:["sharing",uid], enabled, queryFn:async()=>{
    const {data,error}=await supabase.from("sharing_settings").select("*").eq("user_id",uid).maybeSingle();
    if(error) throw error; return data ?? {user_id:uid,history_enabled:false,paused_until:null};
  }, refetchInterval:5000 });
  const [started,setStarted]=useState(false), [allowed,setAllowed]=useState(false), [status,setStatus]=useState("Allow location to use live friend sharing.");
  const [attempt,setAttempt]=useState(0), [native,setNative]=useState(false), [now,setNow]=useState(0);
  const [current,setCurrent]=useState<LiveLocation>();
  const battery=useRef<number|null>(null), last=useRef(0);
  const paused=isPaused(settings.data?.paused_until,now);
  useEffect(()=>{setNative(!!(window as any).Capacitor?.isNativePlatform?.()); setNow(Date.now()); const timer=setInterval(()=>setNow(Date.now()),1000); return()=>clearInterval(timer);},[]);
  useEffect(()=>{
    if(!enabled) return;
    let dead=false;
    async function readBattery(){try {
      if((window as any).Capacitor?.isNativePlatform?.()) { const {Device}=await import("@capacitor/device"); const info=await Device.getBatteryInfo(); if(!dead) battery.current=info.batteryLevel==null?null:Math.round(info.batteryLevel*100); }
      else if("getBattery" in navigator) { const info=await (navigator as any).getBattery(); if(!dead) battery.current=Math.round(info.level*100); }
    } catch { if(!dead) battery.current=null; }}
    void readBattery(); const timer=setInterval(readBattery,60000); return()=>{dead=true;clearInterval(timer);};
  },[enabled]);
  useEffect(()=>{
    if(!enabled || !started || !settings.data || paused) return;
    let dead=false, watcher:string|undefined, web:number|undefined, plugin:BackgroundGeolocationPlugin|undefined, sending=false;
    async function fix(lat:number,lng:number,accuracy:number,speed:number|null){
      if(dead) return; setAllowed(true);
      const point:LiveLocation={user_id:uid,lat,lng,accuracy,updated_at:new Date().toISOString(),speed:speed!=null&&speed>=0?speed:null,battery:battery.current};
      setCurrent(point);
      if(sending || Date.now()-last.current<5000) return;
      sending=true; last.current=Date.now();
      try {const {data,error}=await supabase.rpc("record_location",{_lat:lat,_lng:lng,_accuracy:accuracy,...(point.speed==null?{}:{_speed:point.speed}),...(battery.current==null?{}:{_battery:battery.current})});
        if(!dead) setStatus(error?"Location couldn't be saved. Check your connection.":data?`Sharing live · ±${Math.round(accuracy)} m`:"Waiting for the next location update…");
      } catch {if(!dead) setStatus("Location couldn't be saved. Check your connection.");} finally {sending=false;}
    }
    function fail(message:string){if(!dead){setAllowed(false);setStatus(message);}}
    if((window as any).Capacitor?.isNativePlatform?.()) {
      void import("@capacitor/core").then(async({registerPlugin})=>{
        if(dead)return; plugin=registerPlugin<BackgroundGeolocationPlugin>("BackgroundGeolocation");
        const id=await plugin.addWatcher({backgroundTitle:LOCATION_NOTIFICATION.title,backgroundMessage:LOCATION_NOTIFICATION.message,requestPermissions:true,stale:false,distanceFilter:0},(p,error)=>{
          if(error){fail(error.code==="NOT_AUTHORIZED"?'Allow location in Settings. For background sharing choose “Allow all the time”.':"Location unavailable. Turn on GPS and try again.");return;}
          if(p)void fix(p.latitude,p.longitude,p.accuracy,p.speed);
        });
        if(dead)await plugin.removeWatcher({id});else watcher=id;
      }).catch(()=>fail("Location unavailable. Check permissions and try again."));
    } else if("geolocation" in navigator) {
      web=navigator.geolocation.watchPosition(p=>{void fix(p.coords.latitude,p.coords.longitude,p.coords.accuracy,p.coords.speed);},()=>fail("Location is off. Allow location in your browser and try again."),{enableHighAccuracy:true,maximumAge:0,timeout:20000});
    } else fail("Location isn't supported on this device.");
    return()=>{dead=true;if(web!==undefined)navigator.geolocation.clearWatch(web);if(watcher&&plugin)void plugin.removeWatcher({id:watcher}).catch(()=>{});};
  },[uid,enabled,started,settings.data?.user_id,paused,attempt]);
  async function change(values:{history_enabled?:boolean;paused_until?:string|null}) {
    if(!settings.data)return;
    const {error}=await supabase.from("sharing_settings").upsert({...settings.data,...values,user_id:uid});
    if(error)throw new Error("Couldn't save sharing settings.");
    await cache.invalidateQueries({queryKey:["sharing",uid]});
  }
  return {uid,current,allowed,paused,native,status,settings:settings.data,settingsError:settings.isError,start:()=>{setStarted(true);setAttempt(a=>a+1);setStatus("Getting your location…");},change};
}
export type Sharing = ReturnType<typeof useLocationSharing>;
const button="rounded-md border border-border px-3 py-2 text-xs disabled:opacity-50";
export function SharingControls({sharing:s}:{sharing:Sharing}) {
  const [error,setError]=useState(""),[busy,setBusy]=useState(false);
  async function update(values:Parameters<Sharing["change"]>[0]){setBusy(true);setError("");try{await s.change(values);}catch(e){setError(e instanceof Error?e.message:"Couldn't save settings.");}finally{setBusy(false);}}
  return <section className="space-y-3 rounded-md border border-border bg-card p-4">
    <h2 className="font-semibold">Your location, your choice</h2>
    <p className="text-xs text-muted-foreground">Only accepted friends see your location. Android shows a notification while sharing. You can decline permission, use your vault, or pause sharing.</p>
    <p role="status" className="mono text-xs text-primary">{s.paused?"Sharing paused — friends cannot see your location or history.":s.status}</p>
    {s.settingsError?<p className="text-xs text-destructive">Couldn't load sharing settings. Refresh and try again.</p>:!s.settings?<p className="text-xs">Loading sharing settings…</p>:<>
      {!s.allowed&&!s.paused&&<button className={button} onClick={s.start}>Allow location sharing</button>}
      {s.native&&!s.allowed&&<button className={button} onClick={async()=>{const {registerPlugin}=await import("@capacitor/core"); await registerPlugin<BackgroundGeolocationPlugin>("BackgroundGeolocation").openSettings().catch(()=>setError("Open your phone's app settings to allow location."));}}>Open location settings</button>}
      <div className="flex flex-wrap gap-2"><button className={button} disabled={busy} onClick={()=>void update({paused_until:s.paused?null:new Date(Date.now()+3600000).toISOString()})}>{s.paused?"Resume sharing":"Pause for 1 hour"}</button>
      <button className={button} disabled={busy} onClick={()=>void update({history_enabled:!s.settings?.history_enabled})}>{s.settings.history_enabled?"Turn off history":"Enable 7-day history"}</button></div>
      <p className="text-xs text-muted-foreground">History is {s.settings.history_enabled?"on — accepted friends can look up recorded points":"off — enable it only if you want friends to see past locations"}. No data is invented for missing times.</p>
      <button className={button} disabled={busy} onClick={async()=>{if(!confirm("Delete all your saved location history?"))return;setBusy(true);const {error}=await supabase.from("location_history").delete().eq("user_id",s.uid);setError(error?"Couldn't delete history.":"History deleted.");setBusy(false);}}>Delete my history</button>
    </>}{error&&<p className="text-xs text-primary">{error}</p>}
  </section>;
}
