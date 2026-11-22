# Signal K Victron BLE Consumer

This standalone consumer receives generic advertisement events from the
gateway provider, selects configured Victron devices, and decrypts Instant
Readout data exclusively on the Signal K server.

It requires Signal K Server 2.31 or newer, which provides the official BLE
Provider API.

This consumer is designed for the new Signal K BLE Provider API and the
SensESP BLE Gateway transport. It receives
Victron advertisements through `app.bleApi`, including advertisements supplied
by remote ESP32 gateways, instead of opening a local BlueZ adapter itself. This
allows several consumers to share one BLE stream and supports coverage across
multiple vessel compartments.

## Installation

Install `signalk-victron-ble-consumer` from the Signal K AppStore, then enable
and configure it under **Server > Plugin Config**. Version `0.2.5` includes
SmartSolar MPPT and Orion Smart DC-DC support. The
additional specification-based Victron record decoders are explicitly marked
as untested in the supported-device table below.

To install the released source directly on a Signal K server, use the
`consumer-plugin` directory from the upstream repository tag. The package
manifest lives there, not at the repository root.

```sh
git clone -b v0.2.5 https://github.com/haipule/signalk-ble-gateway.git
cd ~/.signalk
npm install /path/to/signalk-ble-gateway/consumer-plugin
```

Restart Signal K after installation, enable the plugin, and configure each
device with its 32-character Victron advertisement key. The plugin requires
the official Signal K BLE Provider API and a provider that supplies the
advertisements.

## Development installation

```sh
cd consumer-plugin
npm link
cd ~/.signalk
npm link signalk-victron-ble-consumer
```

Restart Signal K, enable the plugin, and configure each device with a
display name, Signal K path, BLE MAC address, and 32-character advertisement
key. The
gateway provider must be enabled at the same time.

The diagnostic web application is available at:

```text
http://SIGNALK-SERVER:3000/signalk-victron-ble-consumer/
```

Keys are never returned by the status API or web application.

In the paths below, `<id>` stands for the device's configured **Signal K
path**, which goes below the group: `1` gives `electrical.batteries.1`.

Where signalk-venus-plugin publishes the same kind of device from a GX
device, the same paths and state names are used, so BLE and GX readings line
up and can be ranked against each other in Signal K's source priorities.

Lynx Smart BMS voltage, current, state of charge, time remaining, consumed
charge and temperature are published below `electrical.batteries.<id>`. The
web application additionally shows BMS error, I/O status, and warning/alarm
bit fields.

A BMV, SmartShunt or Lynx's consumed amp-hours are published as
signalk-venus-plugin publishes them, in coulombs with Venus's sign (negative
while charge has been taken out):

```text
electrical.batteries.<id>.capacity.consumedCharge
```

For example, −75.2 Ah corresponds to −270720 C. Zero is published and
unavailable readings are omitted. Lynx BLE does not supply the separate
history value used by Venus for dischargeSinceFull.

SmartSolar MPPT values are published as solar, the Signal K group that defines
leaves for panel power and daily yield:

```text
electrical.solar.<id>.voltage
electrical.solar.<id>.current
electrical.solar.<id>.panelPower
electrical.solar.<id>.yieldToday
electrical.solar.<id>.loadCurrent
electrical.solar.<id>.controllerMode         state, e.g. bulk, float, not charging
electrical.solar.<id>.controllerModeNumber   state number
```

Yield is published in joules, the Signal K unit for `yieldToday`. The
advertisement carries 0.01 kWh units, which the consumer converts. The state
is published as signalk-venus-plugin publishes it from a GX device, with the
plugin's state names; a state it does not name is sent as its number in
text. The charger error stays in the status API.

Orion XS (record `0x0F`) and Orion Smart DC-DC converters (record `0x04`,
which carries only voltages) are published as a GX device's DC-DC charger.
A GX device can also show an Orion as an alternator; choose **Role:
Alternator** in the device settings to publish it that way instead:

```text
electrical.dcdc.<id>.voltage              output voltage (or electrical.alternator.<id>...)
electrical.dcdc.<id>.current              output current (Orion XS)
electrical.dcdc.<id>.input.voltage
electrical.dcdc.<id>.input.current        (Orion XS)
electrical.dcdc.<id>.chargingMode         state
electrical.dcdc.<id>.chargingModeNumber   state number
```

The DC-DC state names are signalk-venus-plugin's own (for example
`absorbtion`, and `Ext Control` for state 7); states it does not name, such
as 3 (bulk), are sent as their number in text. The alternator names are
`off`, `bulk`, `fault`, `absorption`, `float`, `storage`, `equalize` and
`external control`.

A SmartShunt or BMV set up as a DC energy meter (record `0x0D`) is published
below the group its monitor mode selects, as a GX device classifies it and
signalk-venus-plugin publishes it:

```text
monitor mode                                          group
-9 solar charger                                      electrical.solar
-6 alternator                                         electrical.alternator
-5 fuel cell                                          electrical.fuelcell
-8 wind, -7 shaft generator, -4 water generator,
-3 DC/DC charger, -2 AC charger, -1 generic source     electrical.dcsource
 2 electric drive                                     electrical.motordrive
 6 DC system                                          electrical.dcsystem
 1 generic load, 3 fridge, 4 water pump,
 5 bilge pump, 7 inverter, 8 water heater             electrical.dcload
```

Below it go `voltage`, `current`, `power` (voltage times current, as the GX
computes it), `temperature` when the aux input measures one, and a starter
voltage as `<id>-second.voltage`. The monitor mode is encrypted, so the
settings show the group only once the meter has decoded.

A Smart BatteryProtect is a DC load switch, so it is published under
`electrical.switches`, where signalk-venus-plugin publishes a GX device's
switchable outputs:

```text
electrical.switches.<id>.state           true when the output is on
electrical.switches.<id>.voltage         output voltage, V
electrical.switches.<id>.input.voltage   input (battery side) voltage, V
electrical.switches.<id>.deviceState     e.g. active, off
electrical.switches.<id>.offReason       e.g. remote_input; none when on
```

Neither Signal K nor the venus plugin defines `deviceState` or `offReason`;
they are sent with units and descriptions as metadata.

For Issue #1 testing, please compare these values with `victron-ble read` and
report the plugin status, Signal K paths, and any errors. Do not post the
advertisement key. If raw advertisements are needed, mask the MAC address and
share only the payload and RSSI.

## Device identity and reception

Each Victron device is also published as a Signal K sensor, keyed by its MAC
address written with dashes, so the path is stable across renames:

```text
sensors.<MAC>.name             configured display name
sensors.<MAC>.sensorType       model from the product ID
sensors.<MAC>.vendor           Victron Energy
sensors.<MAC>.advertisedName   name advertised over BLE, when there is one
sensors.<MAC>.RSSI             signal strength, dBm
sensors.<MAC>.lastSeen         time of the last decoded reading
sensors.<MAC>.dataType         path of the readings less its last segment, e.g. electrical.batteries
sensors.<MAC>.instance         last segment of that path, e.g. 2
```

For example, a Smart Battery Sense configured with the path `2`:

```text
sensors.D5-9E-F7-D6-F6-92.sensorType   Smart Battery Sense (Rev2)
sensors.D5-9E-F7-D6-F6-92.dataType     electrical.batteries
sensors.D5-9E-F7-D6-F6-92.instance     2
electrical.batteries.2.voltage         its readings
```

`<dataType>.<instance>` is where the readings are published, which links a
sensor to the battery, charger or inverter it measures. A record type
without a Signal K group (Multi RS) has no `dataType`
or `instance`. The measured item itself gets only
its `name`: a battery watched by a Smart Battery Sense or SmartShunt is not a
Victron product, so no manufacturer is claimed for it. The model is the hex
product ID when it is not known. Identity is published when it changes,
`RSSI` and `lastSeen` with every reading. The measured item's `name` is also
sent with every reading: Signal K's source priorities give a path to a
lower-ranked source once the preferred one has been silent for the fallback
time, so a name sent only once would soon be taken over by, for example, a
Venus virtual battery that repeats its own.

The path can have more than one segment. Two lithium batteries that make up
bank 1 can be `1.lithium.1` and `1.lithium.2`, publishing below
`electrical.batteries.1.lithium.1` and `electrical.batteries.1.lithium.2`.
For the first, `dataType` is `electrical.batteries.1.lithium` and
`instance` is `1`, so `<dataType>.<instance>` is still where the readings
are. A leading dot, as in `.1.lithium.1`, is ignored.

The source of a device's data is its display name, so Signal K shows it as
`signalk-victron-ble-consumer.<name>`, e.g.
`signalk-victron-ble-consumer.12v Bat 1`. Names must therefore differ, and
renaming a device changes its source.

## Configuring devices

The plugin has its own configuration page in the Signal K admin UI (Server,
Plugin Config, Victron BLE Consumer), in place of a generated form. It has
two areas. The plugin only listens for devices while it is running. Before
it has ever been configured the admin UI shows no Enabled switch, so the
page offers **Start listening**, which saves the configuration (no devices
yet) and so enables the plugin; the devices it hears then appear.

- **Victron devices** lists every Victron device heard in the last 15
  minutes, plus every configured device, in tabs: **Configured** first, then
  by type (**Batteries**; **Converters** for solar, DC-DC and AC chargers,
  inverters and inverter/chargers; **Smart BatteryProtect**; **DC Energy
  Meters**; **Other**).
  Each row shows the name, type, MAC address, RSSI, when it was last heard,
  its Signal K path and its status (Online, Waiting,
  Wrong key, Not heard, Disabled). The list refreshes every 5 seconds and
  is ordered by type, then name, so rows stay put as signal strength changes.
- **Device settings**: click a device to add it, or to change it if it is
  already configured. The MAC address and a display name are filled in from
  what was heard; enter the advertisement key from VictronConnect (device
  settings, Product info, Instant readout details, Show encryption data) and
  the **Signal K path** below the device's group, shown in front of the
  field: `2` for `electrical.batteries.2`. Two devices cannot share a path
  in the same group. A type Signal K has no group for (Multi RS)
  needs none. A VE.Bus
  inverter/charger takes one path, used below both inverters and chargers;
  the table lists both. A BMV or
  SmartShunt also offers the secondary battery path. **Add device** or **Save** stores it, **Remove** deletes it.

  The Name column shows a configured device's display name, otherwise the
  name it advertises. One advertisement carries at most 29 characters of
  name, so devices with longer names send them shortened, e.g.
  `24v Lithium House Bank NG (40`; correct the display name to the full one.
  The advertised name stays available as `sensors.<MAC>.advertisedName`.

Devices are identified without their key: the product ID and record type
travel in the unencrypted Instant Readout header, and the advertised name in
clear. Up to 256 devices are remembered, the least recently heard dropped
first; the list survives a plugin restart but not a server restart.

The page is `public/remoteEntry.js`, loaded by the admin UI because
`package.json` carries the keyword `signalk-plugin-configurator`. It is
written without a bundler and uses the admin UI's own React, so the plugin
has no build step and no runtime dependencies. It reads
`/plugins/signalk-victron-ble-consumer/devices`, which needs an admin login
and never returns advertisement keys.

## VE.Bus inverter/chargers

A MultiPlus or Quattro with a VE.Bus Smart dongle (record 0x0C) is published
on the paths signalk-venus-plugin uses for the same inverter/charger read
from a GX device, so the two line up path for path and can be ranked in
Signal K's source priorities. The one configured path is used below both
groups:

```text
electrical.chargers.<id>.voltage                  battery voltage, V
electrical.chargers.<id>.current                  battery current, A (+ charging)
electrical.chargers.<id>.temperature              battery temperature, K
electrical.chargers.<id>.capacity.stateOfCharge   ratio
electrical.chargers.<id>.chargingMode             state, e.g. inverting, float, external control
electrical.chargers.<id>.chargingModeNumber       state number, e.g. 252
electrical.inverters.<id>.inverterMode            state, as chargingMode
electrical.inverters.<id>.inverterModeNumber      state number
electrical.inverters.<id>.acin.power              active AC input power, W
electrical.inverters.<id>.acout.power             AC output power, W
```

As with the venus plugin, nothing is published under `electrical.batteries`:
the battery's own monitor publishes there.

The state names are signalk-venus-plugin's, not Signal K's charging mode
enumeration, so both plugins send the same values. `sensors.<MAC>.dataType`
is `electrical.inverters`. The active AC input's number (the advertisement
does not say whether it is shore or generator), the VE.Bus error and the
combined alarm stay in the status API.

## Records decoded from the specification but not yet tested

The following records are decoded from the published Victron "Extra
manufacturer data" specification, with tests built from the documented
layouts. No hardware was available, so their values are unverified.

```text
0x02  battery monitor   SmartShunt, BMV   -> electrical.batteries.<id>
0x03  inverter          Phoenix           -> electrical.inverters.<id>
0x05  SmartLithium                        -> electrical.batteries.<id>
0x06  Inverter RS                         -> electrical.inverters.<id>
0x0B  Multi RS                            -> diagnostic only
```

A Smart Battery Sense has no current sensor and fills the battery monitor
record's current with its largest positive value (2097.151 A); that value is
treated as unavailable, like the specification's all-ones NA.

The battery monitor and DC energy meter records carry a 16-bit auxiliary field
whose meaning depends on a 2-bit selector stored after it: starter voltage,
mid-point voltage, or temperature. Only the selected reading is returned; the
others are null, because the same bits mean different things per device
configuration. Mid-point voltage has no Signal K leaf and remains available in
the status API only. For a BMV or SmartShunt whose auxiliary input measures a
separate starter battery, set the optional **Secondary battery path** on
that device. An auxiliary voltage is then published as
`electrical.batteries.<secondary path>.voltage`; temperature and mid-point modes
never use this mapping. Leave the option empty to retain the default behavior.
The device settings offer the option only for a device identified as a BMV
or SmartShunt from its advertised model ID that sends battery monitor records
(a shunt set up as a DC energy meter does not), or one that already has a
value.
The DC energy meter has no mid-point reading, so that selector is rejected for
it rather than producing a value the record does not carry.

SmartLithium cell voltages are reported as a bound and a voltage, because the
specification defines the two end values as thresholds rather than
measurements:

```text
{ bound: 'below', voltage_v: 2.61 }   cell is under 2.61 V, no lower bound given
{ bound: 'exact', voltage_v: 3.25 }   a measurement
{ bound: 'above', voltage_v: 3.85 }   cell is over 3.85 V, no upper bound given
null                                  not available
```

An unavailable cell keeps its position in the list, so cell numbering stays
meaningful when one reading is missing.

Besides pack `voltage` and `temperature`, a SmartLithium battery publishes
each available cell as `electrical.batteries.<id>.cell<N>.voltage` (V; a
bound is published at its threshold) and the balancer as
`electrical.batteries.<id>.balancerStatus` (`balanced`, `balancing`,
`imbalance` or `unknown`). Signal K defines neither leaf, so these follow the
paths bt-sensors-plugin-sk uses for the same battery, with units and
descriptions sent as metadata. The record carries no current or state of
charge; those come from the battery monitor or BMS. The BMS and error flags
stay in the status API.

Record `0x07` (GX device) is not implemented: the specification marks its
layout as still to be determined and subject to change.

Record `0x08` (AC charger: Phoenix Smart and Blue Smart IP chargers) is
checked against live chargers. It is published as signalk-venus-plugin
publishes a charger read from a GX device:

```text
electrical.chargers.<id>.voltage                 output 1 voltage, V
electrical.chargers.<id>.current                 output 1 current, A
electrical.chargers.<id>-second.voltage          output 2, on a charger that has it
electrical.chargers.<id>-second.current
electrical.chargers.<id>-third.voltage           output 3
electrical.chargers.<id>-third.current
electrical.chargers.<id>.temperature             K
electrical.chargers.<id>.acin.1.current          AC input current, A
electrical.chargers.<id>.chargingMode            state, e.g. bulk, storage, power supply
electrical.chargers.<id>.chargingModeNumber      state number
```

The error code stays in the status API.

If you have any of these devices, please compare the plugin values with
VictronConnect and report the result. Do not post advertisement keys, and mask
MAC addresses in any capture you share.
