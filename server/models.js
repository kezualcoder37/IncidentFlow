import mongoose from 'mongoose'
const { Schema, model } = mongoose
const id = Schema.Types.ObjectId
const tenant = { type: id, required: true, index: true }
const expiry = { type: Date, expires: 0 }
const requiredText = { type: String, required: true }
export const Workspace = model(
  'Workspace',
  new Schema({
    name: requiredText,
    counter: { type: Number, default: 1000 },
    expiresAt: expiry,
  }),
)
const userSchema = new Schema(
  {
    workspace: tenant,
    name: requiredText,
    email: { type: String, required: true, unique: true },
    password: { type: String, select: false },
    role: { type: String, enum: ['Admin', 'Responder'], default: 'Responder' },
    invitation: { type: String, unique: true, sparse: true, select: false },
    lastRead: { type: Date, default: Date.now },
    expiresAt: expiry,
  },
  { timestamps: true },
)
export const User = model('User', userSchema)
export const Session = model(
  'Session',
  new Schema({
    digest: { type: String, required: true, unique: true },
    user: { type: id, required: true },
    expiresAt: expiry,
  }),
)
export const Invitation = model(
  'Invitation',
  new Schema({
    digest: { type: String, required: true, unique: true },
    workspace: tenant,
    expiresAt: expiry,
  }),
)
const serviceSchema = new Schema(
  {
    workspace: tenant,
    name: requiredText,
    description: String,
    key: requiredText,
    expiresAt: expiry,
  },
  { timestamps: true },
)
serviceSchema.index({ workspace: 1, key: 1 }, { unique: true })
export const Service = model('Service', serviceSchema)
const eventSchema = new Schema(
  {
    actor: { type: id, required: true },
    action: requiredText,
    note: String,
    at: { type: Date, required: true, default: Date.now },
  },
  { _id: false },
)
const incidentSchema = new Schema(
  {
    workspace: tenant,
    number: { type: Number, required: true },
    title: requiredText,
    description: String,
    severity: { type: Number, required: true, min: 1, max: 4 },
    status: { type: String, required: true, default: 'Investigating' },
    assignee: { type: id, default: null },
    service: { type: id, required: true },
    events: [eventSchema],
    resolvedAt: { type: Date, default: null },
    archived: { type: Boolean, default: false },
    expiresAt: expiry,
  },
  { timestamps: true, versionKey: 'version', optimisticConcurrency: true },
)
incidentSchema.index({ workspace: 1, number: 1 }, { unique: true })
incidentSchema.index({ workspace: 1, updatedAt: -1 })
export const Incident = model('Incident', incidentSchema)
