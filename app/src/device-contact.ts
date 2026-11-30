import type {DeviceDef} from './devices.ts';
import type {Position} from './world.ts';

export const DEVICE_REACH_SECONDS=.65;
export const DEVICE_RELEASE_SECONDS=.36;

/** The foot mark is relative to the device, so it follows carried equipment. */
export function deviceContactSpot(device:DeviceDef,y:number):Position|undefined{
 const off=device.contactOffset;
 if(!off)return;
 const s=Math.sin(device.heading),c=Math.cos(device.heading);
 return {x:device.x+off.x*c+off.z*s,y,z:device.z-off.x*s+off.z*c};
}

export type DeviceContact={
 device:DeviceDef;
 goal:Position;
 /** Seconds relative to switching off: negative on approach, positive while withdrawing. */
 seconds:number;
};
