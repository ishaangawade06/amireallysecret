import { describe, expect, it } from "vitest";
import { distanceMeters, historyWindow, isPaused, LOCATION_NOTIFICATION, movement, nearestPoint } from "../lib/location-rules";
describe("Location sharing rules",()=>{
  it("keeps location disclosure in the friendly notification",()=>{expect(LOCATION_NOTIFICATION.message).toBe("Hi 👋🏻 · Location sharing is on");});
  it("pauses for an hour, then expires",()=>{const now=Date.UTC(2027,0,1,12);const until=new Date(now+3600000).toISOString();expect(isPaused(until,now)).toBe(true);expect(isPaused(until,now+3600000)).toBe(false);expect(isPaused(null,now)).toBe(false);});
  it("only accepts history times within seven days and never future times",()=>{const now=Date.UTC(2027,0,1,12);expect(historyWindow(new Date(now-86400000).toISOString(),now).target).toBe(now-86400000);expect(()=>historyWindow(new Date(now-8*86400000).toISOString(),now)).toThrow();expect(()=>historyWindow(new Date(now+60000).toISOString(),now)).toThrow();});
  it("shows the nearest recorded point, without inventing an exact position",()=>{const target=Date.UTC(2027,0,1,2,34);const points=[{recorded_at:new Date(target-60000).toISOString()},{recorded_at:new Date(target+10000).toISOString()}];expect(nearestPoint(points,target)).toBe(points[1]);expect(nearestPoint([],target)).toBeUndefined();});
  it("computes friend distance in metres",()=>{expect(distanceMeters({lat:0,lng:0},{lat:0,lng:0})).toBe(0);expect(distanceMeters({lat:0,lng:0},{lat:0,lng:1})).toBeCloseTo(111194.93,1);});
  it("does not invent movement when speed is unavailable",()=>{expect(movement(null)).toBe("Movement unknown");expect(movement(0)).toBe("Still");expect(movement(10)).toBe("Moving · 36 km/h");});
});
