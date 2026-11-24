'use strict'

const test = require('node:test')
const assert = require('node:assert/strict')
const { CONFIG_SCHEMA } = require('../lib/config-schema')

test('describes the stored device configuration', () => {
  const item = CONFIG_SCHEMA.properties.devices.items
  assert.deepEqual(item.required, ['id', 'name', 'mac', 'advertisementKey'])
  assert.deepEqual(Object.keys(item.properties),
    ['id', 'name', 'mac', 'advertisementKey', 'secondaryBattery', 'role', 'enabled'])
  assert.equal(CONFIG_SCHEMA.properties.discovered, undefined)
})

test('the path pattern accepts any segment without a dot, as Signal K does', () => {
  const pattern = new RegExp(CONFIG_SCHEMA.properties.devices.items.properties.id.pattern)
  for (const id of ['1', '.1.lithium.2', '12VLithiumHouseBank (400Ah)', 'house bank.starter']) {
    assert.ok(pattern.test(id), id)
  }
  for (const id of ['', 'a..b', 'a.', ' a', 'a. b', 'a .b']) {
    assert.ok(!pattern.test(id), id)
  }
})
