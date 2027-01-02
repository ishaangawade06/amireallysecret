import { readFileSync } from "node:fs";
import { beforeAll, afterAll, describe, expect, it } from "vitest";
const paths=[process.env["LOCATION_TEST_A"],process.env["LOCATION_TEST_B"]];
describe.skipIf(!paths.every(Boolean))("Location consent integration",()=>{
 let users:{id:string;token:string;name:string}[]=[],base="",key="",friendId="";
 async function req(i:number,path:string,method="GET",body?:unknown){return fetch(`${base}/rest/v1/${path}`,{method,headers:{apikey:key,Authorization:`Bearer ${users[i]!.token}`,"Content-Type":"application/json",Prefer:"return=representation"},...(body===undefined?{}:{body:JSON.stringify(body)})});}
 async function rows(i:number,path:string){const r=await req(i,path);expect(r.status).toBe(200);return await r.json() as unknown[];}
 beforeAll(async()=>{const env=readFileSync(".env","utf8");const val=(name:string)=>env.match(new RegExp(`^${name}=["']?([^"'\\r\\n]+)`,"m"))?.[1]??"";base=val("VITE_SUPABASE_URL");key=val("VITE_SUPABASE_PUBLISHABLE_KEY");users=paths.map(p=>{const s=JSON.parse(readFileSync(p!,"utf8")).session;return {id:s.user.id,token:s.access_token,name:`loc_${s.user.id.slice(0,8)}`};});for(const [i,u]of users.entries())expect((await req(i,"profiles","POST",{id:u.id,username:u.name})).status).toBe(201);});
 afterAll(async()=>{if(friendId)await req(0,`friendships?id=eq.${friendId}`,"DELETE");for(const [i,u]of users.entries()){for(const table of ["location_history","saved_places","safety_alerts"])await req(i,`${table}?user_id=eq.${u.id}`,"DELETE");}});
 it("requires consent and acceptance for history, keeps settings and places private",async()=>{
 const a=users[0]!,b=users[1]!;
 expect((await req(0,"rpc/record_location","POST",{_lat:18,_lng:73,_accuracy:10})).status).toBe(200);
 expect(await rows(0,`location_history?user_id=eq.${a.id}`)).toHaveLength(0);
 expect((await req(0,"sharing_settings","POST",{user_id:a.id,history_enabled:true})).status).toBe(201);
 expect((await req(0,`locations?user_id=eq.${a.id}`,"PATCH",{updated_at:new Date(Date.now()-10000).toISOString()})).status).toBe(200);
 expect(await (await req(0,"rpc/record_location","POST",{_lat:18,_lng:73,_accuracy:10,_speed:1,_battery:85})).json()).toBe(true);
 expect(await rows(0,`location_history?user_id=eq.${a.id}`)).toHaveLength(1);
 expect(await rows(1,`location_history?user_id=eq.${a.id}`)).toHaveLength(0);
 expect(await rows(1,`locations?user_id=eq.${a.id}`)).toHaveLength(0);
 expect((await req(0,"rpc/send_friend_request","POST",{_username:b.name})).status).toBe(200);
 const friends=await rows(0,`friendships?requester=eq.${a.id}&addressee=eq.${b.id}`) as {id:string}[];friendId=friends[0]!.id;
 expect(await rows(1,`location_history?user_id=eq.${a.id}`)).toHaveLength(0);
 expect((await req(1,`friendships?id=eq.${friendId}`,"PATCH",{status:"accepted"})).status).toBe(200);
 expect(await rows(1,`location_history?user_id=eq.${a.id}`)).toHaveLength(1);
 expect((await req(0,"saved_places","POST",{user_id:a.id,name:"Test home",lat:18,lng:73})).status).toBe(201);
 expect(await rows(1,`saved_places?user_id=eq.${a.id}`)).toHaveLength(0);
 expect(await rows(1,`sharing_settings?user_id=eq.${a.id}`)).toHaveLength(0);
 expect((await req(0,`sharing_settings?user_id=eq.${a.id}`,"PATCH",{history_enabled:false})).status).toBe(200);
 expect(await rows(1,`location_history?user_id=eq.${a.id}`)).toHaveLength(0);
 });
 it("pausing hides live location and rejects writes, and alerts remain limited to accepted friends",async()=>{
 const a=users[0]!;
 expect((await req(0,`sharing_settings?user_id=eq.${a.id}`,"PATCH",{history_enabled:true,paused_until:new Date(Date.now()+3600000).toISOString()})).status).toBe(200);
 expect(await rows(1,`locations?user_id=eq.${a.id}`)).toHaveLength(0);expect(await rows(1,`location_history?user_id=eq.${a.id}`)).toHaveLength(0);
 expect(await (await req(0,"rpc/record_location","POST",{_lat:19,_lng:74})).json()).toBe(false);
 expect((await req(0,`locations?user_id=eq.${a.id}`,"PATCH",{lat:19})).status).toBeGreaterThanOrEqual(400);
 expect((await req(0,"safety_alerts","POST",{user_id:a.id,kind:"sos",lat:18,lng:73})).status).toBe(201);
 expect(await rows(1,`safety_alerts?user_id=eq.${a.id}`)).toHaveLength(1);
 expect((await req(1,`friendships?id=eq.${friendId}`,"DELETE")).status).toBe(200);friendId="";
 expect(await rows(1,`safety_alerts?user_id=eq.${a.id}`)).toHaveLength(0);
 expect((await req(0,`sharing_settings?user_id=eq.${a.id}`,"PATCH",{paused_until:null})).status).toBe(200);
 expect((await req(0,"rpc/record_location","POST",{_lat:100,_lng:73})).status).toBeGreaterThanOrEqual(400);
 });
});
