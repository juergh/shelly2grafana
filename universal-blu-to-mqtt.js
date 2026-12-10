/**
 * Universal BLU to MQTT Script

Short description

  - This script is about shares any BLU product's complete payload to MQTT.
  - The script should not require an individual BLU device's MAC address, rather it will "listen"
    for any BLU device.
  - It would use the MAC address to create the topic, with a key-value for each data point in the
    payload.

Running Process

Here is the summary of how it works:
  - Scanning: The script will open a BLU passive scan to receive any BLU device data. Using the
    BLE.Scanner.Start and BLE.Scanner.Subscribe modules.
  - Data Extraction: For each device found, it checks for service data associated with the BTHome
    standard (Service ID: fcd2).
  - Decoding: The BTHomeDecoder decodes the service data into human-readable format, including
    details such as temperature, battery, etc.
  - MQTT Push: The MQTT uses each device MAC address as a topic, then publishes device
    service_data or any other data you want to the MQTT.

 */


// List of allowed device MAC addresses
const AllowedMacs = [
  // Gateway 1
  "7c:c6:b6:9f:78:e5", // BLU HT 1-1
  "7c:c6:b6:9f:39:1a", // BLU HT 1-2
  "0c:ef:f6:02:de:e7", // BLU HT 1-3
  "7c:c6:b6:76:fd:f6", // BLU HT 1-4
  // Gateway 2
  "f4:01:cc:21:d0:f9", // BLU HT Display
  "7c:c6:b6:74:75:59", // BLU HT 2-2
  "0c:ef:f6:02:b9:bf", // BLU HT 2-3
];

// *********************** Decoding Method ***********************
const uint8 = 0;
const int8 = 1;
const uint16 = 2;
const int16 = 3;
const uint24 = 4;
const int24 = 5;
const uint32 = 6;
const int32 = 7;

// The BTH object defines the structure of the BTHome data. Complete
// table from the BTHome v2 spec (bthome.io/format): every fixed-size
// object, so a device that sends more than the classic
// pid/battery/humidity/temperature quadruple (e.g. the BLU H&T
// Display, which inserts a low-battery flag) decodes fully instead of
// truncating at the first unknown object.
const BTH = {
  0x00: { n: "pid", t: uint8 },
  0x01: { n: "battery", t: uint8, u: "%" },
  0x02: { n: "temperature", t: int16, f: 0.01, u: "tC" },
  0x03: { n: "humidity", t: uint16, f: 0.01, u: "%" },
  0x04: { n: "pressure", t: uint24, f: 0.01, u: "hPa" },
  0x05: { n: "illuminance", t: uint24, f: 0.01 },
  0x06: { n: "mass_kg", t: uint16, f: 0.01, u: "kg" },
  0x07: { n: "mass_lb", t: uint16, f: 0.01, u: "lb" },
  0x08: { n: "dewpoint", t: int16, f: 0.01, u: "tC" },
  0x09: { n: "count8", t: uint8 },
  0x0a: { n: "energy_24", t: uint24, f: 0.001, u: "kWh" },
  0x0b: { n: "power_24", t: uint24, f: 0.01, u: "W" },
  0x0c: { n: "voltage_16", t: uint16, f: 0.001, u: "V" },
  0x0d: { n: "pm25", t: uint16, u: "ug/m3" },
  0x0e: { n: "pm10", t: uint16, u: "ug/m3" },
  0x0f: { n: "generic_boolean", t: uint8 },
  0x10: { n: "power_state", t: uint8 },
  0x11: { n: "opening", t: uint8 },
  0x12: { n: "co2", t: uint16, u: "ppm" },
  0x13: { n: "tvoc", t: uint16, u: "ug/m3" },
  0x14: { n: "moisture_16", t: uint16, f: 0.01, u: "%" },
  0x15: { n: "battery_low", t: uint8 },
  0x16: { n: "battery_charging", t: uint8 },
  0x17: { n: "carbon_monoxide", t: uint8 },
  0x18: { n: "cold", t: uint8 },
  0x19: { n: "connectivity", t: uint8 },
  0x1a: { n: "door", t: uint8 },
  0x1b: { n: "garage_door", t: uint8 },
  0x1c: { n: "gas", t: uint8 },
  0x1d: { n: "heat", t: uint8 },
  0x1e: { n: "light", t: uint8 },
  0x1f: { n: "lock", t: uint8 },
  0x20: { n: "moisture_detected", t: uint8 },
  0x21: { n: "motion", t: uint8 },
  0x22: { n: "moving", t: uint8 },
  0x23: { n: "occupancy", t: uint8 },
  0x24: { n: "plug", t: uint8 },
  0x25: { n: "presence", t: uint8 },
  0x26: { n: "problem", t: uint8 },
  0x27: { n: "running", t: uint8 },
  0x28: { n: "safety", t: uint8 },
  0x29: { n: "smoke", t: uint8 },
  0x2a: { n: "sound", t: uint8 },
  0x2b: { n: "tamper", t: uint8 },
  0x2c: { n: "vibration", t: uint8 },
  0x2d: { n: "window", t: uint8 },
  0x2e: { n: "humidity", t: uint8, u: "%" },
  0x2f: { n: "moisture", t: uint8, u: "%" },
  0x3a: { n: "button", t: uint8 },
  0x3c: { n: "dimmer", t: uint16 },
  0x3d: { n: "count16", t: uint16 },
  0x3e: { n: "count32", t: uint32 },
  0x3f: { n: "rotation", t: int16, f: 0.1 },
  0x40: { n: "distance_mm", t: uint16, u: "mm" },
  0x41: { n: "distance_m", t: uint16, f: 0.1, u: "m" },
  0x42: { n: "duration", t: uint24, f: 0.001, u: "s" },
  0x43: { n: "current", t: uint16, f: 0.001, u: "A" },
  0x44: { n: "speed", t: uint16, f: 0.01, u: "m/s" },
  0x45: { n: "temperature", t: int16, f: 0.1, u: "tC" },
  0x46: { n: "uv_index", t: uint8, f: 0.1 },
  0x47: { n: "volume_16", t: uint16, f: 0.1, u: "L" },
  0x48: { n: "volume_ml", t: uint16, u: "mL" },
  0x49: { n: "volume_flow_rate", t: uint16, f: 0.001, u: "m3/h" },
  0x4a: { n: "voltage_01", t: uint16, f: 0.1, u: "V" },
  0x4b: { n: "gas_24", t: uint24, f: 0.001, u: "m3" },
  0x4c: { n: "gas_32", t: uint32, f: 0.001, u: "m3" },
  0x4d: { n: "energy_32", t: uint32, f: 0.001, u: "kWh" },
  0x4e: { n: "volume_32", t: uint32, f: 0.001, u: "L" },
  0x4f: { n: "water", t: uint32, f: 0.001, u: "L" },
  0x50: { n: "timestamp", t: uint32 },
  0x51: { n: "acceleration", t: uint16, f: 0.001, u: "m/s2" },
  0x52: { n: "gyroscope", t: uint16, f: 0.001, u: "deg/s" },
  0x55: { n: "volume_storage", t: uint32, f: 0.001, u: "L" },
  0x56: { n: "conductivity", t: uint16, u: "uS/cm" },
  0x57: { n: "temperature_1", t: int8, u: "tC" },
  0x58: { n: "temperature_035", t: int8, f: 0.35, u: "tC" },
  0x59: { n: "count_s8", t: int8 },
  0x5a: { n: "count_s16", t: int16 },
  0x5b: { n: "count_s32", t: int32 },
  0x5c: { n: "power_s32", t: int32, f: 0.01, u: "W" },
  0x5d: { n: "current_s16", t: int16, f: 0.001, u: "A" },
  0x5e: { n: "direction", t: uint16, f: 0.01, u: "deg" },
  0x5f: { n: "precipitation", t: uint16, f: 0.1, u: "mm" },
  0x60: { n: "channel", t: uint8 },
  0x61: { n: "rotational_speed", t: uint16, u: "rpm" },
  0x62: { n: "speed_s32", t: int32, f: 0.000001, u: "m/s" },
  0x63: { n: "acceleration_s32", t: int32, f: 0.000001, u: "m/s2" },
  0x64: { n: "light_level", t: uint8 },
  0x65: { n: "settings_revision", t: uint8 },
  0x66: { n: "frequency", t: uint16, f: 0.01, u: "Hz" },
  0x67: { n: "progress", t: uint8, u: "%" },
  0xf0: { n: "device_type_id", t: uint16 },
  0xf1: { n: "firmware_version", t: uint32 },
  0xf2: { n: "firmware_version_24", t: uint24 },
};

// Variable-length objects (text, raw): the byte after the object id
// holds the payload length. Skipped with their length; the payload is
// not decoded. (Command objects 0x3b are rare and not handled.)
const BTH_VARIABLE = [0x53, 0x54];

function getByteSize(type) {
  if (type === uint8 || type === int8) return 1;
  if (type === uint16 || type === int16) return 2;
  if (type === uint24 || type === int24) return 3;
  if (type === uint32 || type === int32) return 4;
  //impossible as advertisements are much smaller;
  return 255;
}

// functions for decoding and unpacking the service data from Shelly BLU devices
const BTHomeDecoder = {
  utoi: function (num, bitsz) {
    const mask = 1 << (bitsz - 1);
    return num & mask ? num - (1 << bitsz) : num;
  },
  getUInt8: function (buffer) {
    return buffer.at(0);
  },
  getInt8: function (buffer) {
    return this.utoi(this.getUInt8(buffer), 8);
  },
  getUInt16LE: function (buffer) {
    return 0xffff & ((buffer.at(1) << 8) | buffer.at(0));
  },
  getInt16LE: function (buffer) {
    return this.utoi(this.getUInt16LE(buffer), 16);
  },
  getUInt24LE: function (buffer) {
    return (
      0x00ffffff & ((buffer.at(2) << 16) | (buffer.at(1) << 8) | buffer.at(0))
    );
  },
  getInt24LE: function (buffer) {
    return this.utoi(this.getUInt24LE(buffer), 24);
  },
  getUInt32LE: function (buffer) {
    return (
      ((buffer.at(3) * 0x1000000) +
        ((buffer.at(2) << 16) | (buffer.at(1) << 8) | buffer.at(0))) >>> 0
    );
  },
  getInt32LE: function (buffer) {
    return this.utoi(this.getUInt32LE(buffer), 32);
  },
  getBufValue: function (type, buffer) {
    if (buffer.length < getByteSize(type)) return null;
    let res = null;
    if (type === uint8) res = this.getUInt8(buffer);
    if (type === int8) res = this.getInt8(buffer);
    if (type === uint16) res = this.getUInt16LE(buffer);
    if (type === int16) res = this.getInt16LE(buffer);
    if (type === uint24) res = this.getUInt24LE(buffer);
    if (type === int24) res = this.getInt24LE(buffer);
    if (type === uint32) res = this.getUInt32LE(buffer);
    if (type === int32) res = this.getInt32LE(buffer);
    return res;
  },

  // Unpacks the service data buffer from a Shelly BLU device
  unpack: function (buffer) {
    //beacons might not provide BTH service data
    if (typeof buffer !== "string" || buffer.length === 0) return null;
    let result = {};
    let _dib = buffer.at(0);
    result["encryption"] = _dib & 0x1 ? true : false;
    result["BTHome_version"] = _dib >> 5;
    if (result["BTHome_version"] !== 2) return null;
    //can not handle encrypted data
    if (result["encryption"]) return result;
    buffer = buffer.slice(1);

    let _bth;
    let _value;
    while (buffer.length > 0) {
      // variable-length objects: skip with their length byte
      if (BTH_VARIABLE.indexOf(buffer.at(0)) !== -1 && buffer.length > 1) {
        buffer = buffer.slice(2 + buffer.at(1));
        continue;
      }
      _bth = BTH[buffer.at(0)];
      if (typeof _bth === "undefined") {
        // Unknown object: keep decoding impossible (unknown size), but
        // report the id so it is visible in MQTT/InfluxDB, not just in
        // the gateway console.
        console.log("BTH: Unknown type 0x" + buffer.at(0).toString(16));
        result["unknown_object"] = "0x" + buffer.at(0).toString(16);
        break;
      }
      buffer = buffer.slice(1);
      _value = this.getBufValue(_bth.t, buffer);
      if (_value === null) break;
      if (typeof _bth.f !== "undefined") _value = _value * _bth.f;

      if (typeof result[_bth.n] === "undefined") {
        result[_bth.n] = _value;
      }
      else {
        if (Array.isArray(result[_bth.n])) {
          result[_bth.n].push(_value);
        }
        else {
          result[_bth.n] = [
            result[_bth.n],
            _value
          ];
        }
      }

      buffer = buffer.slice(getByteSize(_bth.t));
    }
    return result;
  },
};

// ***********************  Main Methods ***********************

const BTHOME_SVC_ID_STR = "fcd2";

// Bluetooth scan options
const SCAN_OPTION = {
  duration_ms: BLE.Scanner.INFINITE_SCAN, // Scan duration
  active: false,
}

// Push BLE devices to MQTT
function pushToMQ(addr, message) {
  if (!MQTT.isConnected()) return false; // Check the MQTT status

  MQTT.publish("shellies/shellyblu-" + addr.split(":").join("") + "/info", message);

  return true
}

// BLE scan callback
function scanCB(ev, res) {
  if (ev !== BLE.Scanner.SCAN_RESULT) return;
  const addr = res.addr; // Get devive's MAC address
  if (typeof res.service_data === 'undefined' || typeof res.service_data[BTHOME_SVC_ID_STR] === 'undefined') return;
  if (typeof addr === 'undefined') return; // If the device addredd is empty, return
  if (AllowedMacs.indexOf(addr) === -1) return;  // Device's MAC is not in the AllowedMacs list

  try {
    const decodeData = BTHomeDecoder.unpack(res.service_data[BTHOME_SVC_ID_STR]); // Decode service data

    // Combine data
    const postMessage = {
      addr: addr,
      rssi: res.rssi,
      local_name: res.local_name || "",
      service_data: decodeData,
    };

    // console.log(res.local_name, JSON.stringify(postMessage));

    // post data to MQTT
    pushToMQ(addr, JSON.stringify(postMessage));

  } catch (err) {
    console.log(err)
  }

}

function init() {
  // get the config of ble component
  const BLEConfig = Shelly.getComponentConfig("ble");

  // exit if the BLE isn't enabled
  if (!BLEConfig.enable) {
    console.log(
      "Error: The Bluetooth is not enabled, please enable it from settings"
    );
    return;
  }

  // check if the scanner is already running
  if (BLE.Scanner.isRunning()) {
    console.log("Info: The BLE gateway is running, the BLE scan configuration is managed by the device");
  }
  else {
    // start the scanner
    const bleScanner = BLE.Scanner.Start(SCAN_OPTION);

    if (!bleScanner) {
      console.log("Error: Can not start new scanner");
    }
  }

  // subscribe a callback to BLE scanner
  BLE.Scanner.Subscribe(scanCB);
}

init();
