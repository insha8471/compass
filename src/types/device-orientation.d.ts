// Type definitions for DeviceOrientationEvent with iOS-specific requestPermission

interface DeviceOrientationEventConstructor {
  new (type: string, eventInitDict?: DeviceOrientationEventInit): DeviceOrientationEvent;
  requestPermission?: () => Promise<PermissionState>;
}

declare const DeviceOrientationEvent: DeviceOrientationEventConstructor;

