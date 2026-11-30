#!/usr/bin/env node
import fs from 'node:fs'
import path from 'node:path'

const root = path.resolve(new URL('..', import.meta.url).pathname)
const args = new Map()
for (let i = 2; i < process.argv.length; i += 1) {
  if (!process.argv[i].startsWith('--')) continue
  const key = process.argv[i].slice(2)
  args.set(key, process.argv[i + 1]?.startsWith('--') ? true : process.argv[++i])
}

const read = file => JSON.parse(fs.readFileSync(path.resolve(root, file), 'utf8'))
const catalogPath = args.get('catalog') || 'frontend/public/exercises_extended_catalog.json'
const detailsPath = args.get('details') || 'frontend/public/exercises_extended_details.json'
const minimum = Number(args.get('min-count') || 1)
const catalog = read(catalogPath)
const details = read(detailsPath)
const errors = []
const warnings = []

if (!Array.isArray(catalog)) errors.push('catalogue must be an array')
if (!details || typeof details !== 'object' || Array.isArray(details)) errors.push('details must be an object keyed by id')
if (Array.isArray(catalog) && catalog.length < minimum) errors.push(`catalogue has ${catalog.length} rows; expected at least ${minimum}`)

const ids = new Set()
let missingSlug = 0
let missingMedia = 0
for (const [index, row] of (Array.isArray(catalog) ? catalog : []).entries()) {
  if (!row || typeof row !== 'object') { errors.push(`catalogue[${index}] is not an object`); continue }
  if (!/^ext_[^/]+$/.test(String(row.id || ''))) errors.push(`catalogue[${index}] has invalid id`)
  if (ids.has(row.id)) errors.push(`duplicate id: ${row.id}`)
  ids.add(row.id)
  for (const field of ['n', 'bp', 'eq']) if (!String(row[field] || '').trim()) errors.push(`${row.id || index} missing ${field}`)
  if (!row.img && !row.video) missingMedia += 1
  for (const field of ['img', 'video']) {
    if (row[field] && !/^https?:\/\//.test(row[field])) warnings.push(`${row.id}.${field} is not an absolute URL`)
  }
  if (row.slug == null) missingSlug += 1
  if (!details?.[row.id]) errors.push(`${row.id} has no detail record`)
}
if (missingSlug) warnings.push(`${missingSlug} rows have no source slug; the next refresh will add it`)
if (missingMedia) warnings.push(`${missingMedia} rows have no image or video URL`)
for (const id of Object.keys(details || {})) if (!ids.has(id)) warnings.push(`orphan detail record: ${id}`)

const report = { catalog: catalog?.length || 0, details: Object.keys(details || {}).length, errors, warnings }
console.log(JSON.stringify(report, null, 2))
if (errors.length) process.exitCode = 1
