# Tharo Core Enterprise Scalability & UI Architecture Roadmap

**Document Version:** 2.0.0  
**Target Platform:** Tharo Core Enterprise Engine (`kernel-os` backend & `web` Next.js frontend)  
**Authors:** Technical Architecture Group & Engineering Core  
**Date:** October 2026  
**Status:** Canonical Architectural Specification & Phased Roadmap  

---

## Table of Contents
1. [Executive Summary & Architectural Vision](#1-executive-summary--architectural-vision)
   - [1.1 Mission & Architectural Imperatives](#11-mission--architectural-imperatives)
   - [1.2 Target Performance & Scale Benchmarks](#12-target-performance--scale-benchmarks)
   - [1.3 High-Level Enterprise System Topology](#13-high-level-enterprise-system-topology)
   - [1.4 Architectural Invariants & Domain Boundaries](#14-architectural-invariants--domain-boundaries)
2. [Multi-Tenant Horizontal Scaling Architecture](#2-multi-tenant-horizontal-scaling-architecture)
   - [2.1 Multi-Tenant Isolation Paradigm & Zero-Trust Scoping](#21-multi-tenant-isolation-paradigm--zero-trust-scoping)
   - [2.2 Security Remediation: Scoped Tenant Context Middleware](#22-security-remediation-scoped-tenant-context-middleware)
   - [2.3 Dynamic Tenant & Channel Routing Engine](#23-dynamic-tenant--channel-routing-engine)
   - [2.4 Multi-Number WhatsApp Enterprise Hub Architecture](#24-multi-number-whatsapp-enterprise-hub-architecture)
   - [2.5 Role-Based Access Control (RBAC) & Boundary Matrix](#25-role-based-access-control-rbac--boundary-matrix)
   - [2.6 Distributed Ingress Rate Limiting & Tier Enforcement](#26-distributed-ingress-rate-limiting--tier-enforcement)
3. [Queue & Event Architecture (BullMQ & Webhook Streaming)](#3-queue--event-architecture-bullmq--webhook-streaming)
   - [3.1 Limitations of Synchronous Ingestion & Scatter-Gather Cron Polling](#31-limitations-of-synchronous-ingestion--scatter-gather-cron-polling)
   - [3.2 BullMQ Distributed Queue Topology, Ingress Guard & CoEx Detection](#32-bullmq-distributed-queue-topology-ingress-guard--coex-detection)
   - [3.3 Strongly-Typed Job Payload Schemas](#33-strongly-typed-job-payload-schemas)
   - [3.4 Concurrency Bounds, Worker Scaling & Headroom-Aware Meta Tier Pacing](#34-concurrency-bounds-worker-scaling--headroom-aware-meta-tier-pacing)
   - [3.5 Execution-Time Smart 24h Window Interceptor & Wallet Ledger Debit](#35-execution-time-smart-24h-window-interceptor--wallet-ledger-debit)
   - [3.6 Multi-Tenant Fair-Share Scheduling & Starvation Prevention](#36-multi-tenant-fair-share-scheduling--starvation-prevention)
   - [3.7 Resiliency Policies: Jittered Backoff & Channel-Scoped Circuit Breakers](#37-resiliency-policies-jittered-backoff--channel-scoped-circuit-breakers)
   - [3.8 Webhook Dead-Letter Queue (DLQ) & Automated Replay Pipeline](#38-webhook-dead-letter-queue-dlq--automated-replay-pipeline)
   - [3.9 Voice Transcription Pipeline (Groq Whisper Quotas & R2 Vault Streaming)](#39-voice-transcription-pipeline-groq-whisper-quotas--r2-vault-streaming)
4. [Database Scaling & Persistence Strategy (MongoDB & Redis)](#4-database-scaling--persistence-strategy-mongodb--redis)
   - [4.1 MongoDB Atlas Sharding Architecture & Workload-Specific Shard Keys](#41-mongodb-atlas-sharding-architecture--workload-specific-shard-keys)
   - [4.2 Enterprise Connection Pooling & Resiliency Settings](#42-enterprise-connection-pooling--resiliency-settings)
   - [4.3 Comprehensive Indexing Strategy & Query Optimization Matrix](#43-comprehensive-indexing-strategy--query-optimization-matrix)
   - [4.4 Data Lifecycle Management, TTL Indexes & Cold Storage Archival](#44-data-lifecycle-management-ttl-indexes--cold-storage-archival)
   - [4.5 Distributed Concurrency Control: Redis Counters, Day-Level Redlock & Failover Buffering](#45-distributed-concurrency-control-redis-counters-day-level-redlock--failover-buffering)
   - [4.6 Database Failover, Read Preference Routing & High Availability](#46-database-failover-read-preference-routing--high-availability)
5. [Enterprise UI/UX Architecture & Modern Design System](#5-enterprise-uiux-architecture--modern-design-system)
   - [5.1 Next.js 16 App Router Transition: URL-Driven Nested Layouts](#51-nextjs-16-app-router-transition-url-driven-nested-layouts)
   - [5.2 Enterprise State Management: Server State vs. Ephemeral UI State (Cross-Route Persistence)](#52-enterprise-state-management-server-state-vs-ephemeral-ui-state-cross-route-persistence)
   - [5.3 Real-Time Bi-Directional Event Synchronization (Pusher Deduplication & Catch-Up Sync)](#53-real-time-bi-directional-event-synchronization-pusher-deduplication--catch-up-sync)
   - [5.4 High-Performance Dynamic DOM Virtualization (@tanstack/react-virtual & In-Place Patching)](#54-high-performance-dynamic-dom-virtualization-tanstackreact-virtual--in-place-patching)
   - [5.5 Enterprise Design System & Headless Accessibility Primitives](#55-enterprise-design-system--headless-accessibility-primitives)
   - [5.6 Responsive Layout Hierarchy & Mobile Optimization (iOS Visual Viewport Adapter)](#56-responsive-layout-hierarchy--mobile-optimization-ios-visual-viewport-adapter)
   - [5.7 Collaborative Real-Time UX: Active Distributed Agent Collision Lock & CoEx Live Alert Banner](#57-collaborative-real-time-ux-active-distributed-agent-collision-lock--coex-live-alert-banner)
   - [5.8 Pipo AI Silent Voice Copilot UI Integration](#58-pipo-ai-silent-voice-copilot-ui-integration)
6. [Phased Execution Roadmap & Enterprise Implementation Plan](#6-phased-execution-roadmap--enterprise-implementation-plan)
   - [6.1 Phase 1: Foundational Decoupling, Queue Modernization & Zero-Trust Isolation](#61-phase-1-foundational-decoupling-queue-modernization--zero-trust-isolation)
   - [6.2 Phase 2: Enterprise Scale, Real-Time Event Sync & App Router UI](#62-phase-2-enterprise-scale-real-time-event-sync--app-router-ui)
   - [6.3 Phase 3: Enterprise Hardening, Advanced Multi-Region Resilience & Scale](#63-phase-3-enterprise-hardening-advanced-multi-region-resilience--scale)
   - [6.4 Zero-Downtime Data Migration & Cutover Strategy](#64-zero-downtime-data-migration--cutover-strategy)
   - [6.5 Operational Monitoring, Observability & Disaster Recovery Validation](#65-operational-monitoring-observability--disaster-recovery-validation)

---

## 1. Executive Summary & Architectural Vision

### 1.1 Mission & Architectural Imperatives
Tharo Core is an enterprise omnichannel operating system and AI-powered customer engagement platform. Built primarily for service verticals—such as multi-location dental clinics, real estate brokerages, and salon chains—it bridges high-volume WhatsApp Business Cloud API interactions, telephony pipelines, calendar scheduling, Meta Lead Ads ingestion, and automated marketing sequences into a unified interface.

To support high-growth enterprise customers, Tharo Core must scale to handle:
* **High-Throughput Webhook Ingestion:** Ingesting surges of Meta WhatsApp Cloud API webhooks and Meta Lead Gen notifications without dropping connections or exceeding Meta’s 500ms timeout threshold.
* **Elastic Multi-Tenancy:** Ensuring zero-trust data isolation across thousands of discrete organizational tenants and branches, eliminating cross-tenant leakage risks.
* **Asynchronous Queue Offloading:** Replacing single-threaded cron polling with distributed message queues powered by BullMQ over Redis to process high-volume broadcast campaigns and AI tasks without starving critical transactional OTPs.
* **Sub-Second Voice Processing:** Powering Pipo AI, an embedded silent voice-to-action copilot that converts spoken Indian English, Hindi, and Hinglish notes into structured database mutations in under 600ms total latency.
* **Responsive, Virtualized Real-Time Web Cockpit:** Transforming the Next.js frontend into a modern, accessible, virtualized multi-column workspace with deep-linkable URLs, zero-latency state synchronization, and live multi-agent collision avoidance.

### 1.2 Target Performance & Scale Benchmarks
The architecture defined herein is engineered to guarantee the following operational service level agreements (SLAs) under sustained enterprise load:

| Metric / Dimension | Target Benchmark | Measurement Point / Condition |
|---|---|---|
| **Meta Webhook ACK Latency** | **< 15 ms (P99)** | Express ingress handler returning HTTP 200 `EVENT_RECEIVED` |
| **Phone-to-Tenant Channel Resolution** | **< 0.8 ms (P99)** | Redis lookup (`cache:tenant:phone:{phoneNumberId}`) |
| **Speed-to-Lead Greeting Dispatch** | **< 3.0 seconds (P95)** | Ingestion of Meta Lead Ad to outbound WhatsApp welcome greeting |
| **Voice Note Transcription Turnaround** | **< 250 ms (P90)** | Inbound WhatsApp audio streamed to Groq Cloud `whisper-large-v3` |
| **Pipo AI End-to-End Voice-to-Action** | **< 600 ms (P95)** | Voice capture -> Whisper STT (<200ms) -> GPT-4o-mini (<300ms) -> DB mutation |
| **Outbound Message Dispatch Pacing** | **5 to 500 msg/sec** | Dynamic leaky bucket matching Meta WABA tier ceiling (Tier 250 to Unlimited) |
| **API Server Max Concurrency** | **15,000 req/sec** | Horizontally autoscaled ingress cluster behind reverse proxy |
| **Frontend Virtualized Scroll FPS** | **60 FPS** | Chat conversation list containing 10,000+ active contacts |
| **System Uptime & Availability** | **99.99%** | Multi-zone redundancy across API nodes, MongoDB Atlas, and Redis |

### 1.3 High-Level Enterprise System Topology

```
┌────────────────────────────────────────────────────────────────────────────────────────────────┐
│                                   INGRESS & EDGE GATEWAY                                       │
│          Cloudflare Enterprise CDN / Edge Workers (DDoS Protection, SSL, WAF, Anycast)         │
│          • Custom Subdomain Routing: {tenantSlug}.tharo.tech -> Dynamic Edge Header Injection  │
│          • Cryptographic Guard: Meta Webhook X-Hub-Signature-256 HMAC-SHA256 Verification      │
└───────────────────────────────────────────────┬────────────────────────────────────────────────┘
                                                │
                     ┌──────────────────────────┴──────────────────────────┐
                     ▼                                                     ▼
┌─────────────────────────────────────────┐             ┌─────────────────────────────────────────┐
│        NEXT.JS 16 APP ROUTER WEB        │             │      API & WEBHOOK INGRESS CLUSTER      │
│  • URL: app/(workspace)/[tenantSlug]/.. │             │  • Stateless Node.js / Express Workers  │
│  • TanStack Query v5 + Zustand State    │             │  • Zero-Trust enforceTenantScope Guard  │
│  • Radix Headless + Tailwind v4 Tokens  │             │  • Immediate HTTP 200 Webhook ACK       │
│  • Virtualized Chat & Contacts List     │             │  • High-Throughput Job Producer         │
└────────────────────┬────────────────────┘             └────────────────────┬────────────────────┘
                     │                                                       │
                     │  Pusher Real-Time Bus                                 ▼
                     │  (Client-Side Subscription)       ┌────────────────────────────────────────┐
                     │◄──────────────────────────────────┤         REDIS CLUSTER TIER             │
                     │                                   │  • BullMQ Queue Engine Topologies      │
                     │                                   │  • Sub-ms Channel & Subdomain Cache    │
                     │                                   │  • Distributed Leaky Bucket Pacer      │
                     │                                   │  • Redlock Distributed Mutex Locks     │
                     │                                   │  • Sliding-Window Rate Limit Counters  │
                     │                                   └───────────────────┬────────────────────┘
                     │                                                       │
                     │                                   ┌───────────────────┴────────────────────┐
                     │                                   ▼                                        ▼
                     │                 ┌───────────────────────────────────┐    ┌─────────────────────────────────┐
                     │                 │   ASYNCHRONOUS BULLMQ WORKERS     │    │   VOICE & MEDIA PIPELINES       │
                     │                 │   • High-Priority Message Worker  │    │   • Groq Whisper STT (<200ms)   │
                     │                 │   • Bulk Campaign Worker Pool     │    │   • Cloudflare R2 Media Vault   │
                     │                 │   • Webhook Processing Worker     │    │   • Telephony Call Transcriber  │
                     │                 │   • Meta Lead Ads & CAPI Worker   │    │   • Pipo AI Intent Reasoner     │
                     │                 │   • Dead-Letter Replay Processor  │    │   • OpenAI GPT-4o-mini Parser   │
                     │                 └─────────────────┬─────────────────┘    └────────────────┬────────────────┘
                     │                                   │                                       │
                     ▼                                   ▼                                       ▼
┌────────────────────────────────────────────────────────────────────────────────────────────────────────┐
│                                  DATA PERSISTENCE & STORAGE TIER                                       │
│   MongoDB Atlas Sharded Cluster (Compound Hashed Shard Key: { tenantId: "hashed", _id: 1 })           │
│   • Primary Replica Set for High-Durability Writes (w: majority, j: true)                              │
│   • Secondary Replicas for Analytics, Reports, and Contact Exports (secondaryPreferred)                │
│   • Cloudflare R2 Storage ($0 Egress) for WhatsApp Audio, Media Blobs, and Export Archives             │
└────────────────────────────────────────────────────────────────────────────────────────────────────────┘
```

### 1.4 Architectural Invariants & Domain Boundaries
To maintain structural integrity as features expand across multiple engineering teams, the platform enforces five fundamental invariants:

1. **Pipo AI Silent Copilot Invariant (Zero TTS, Zero Dialing):**
   * Pipo NEVER generates spoken audio out (no ElevenLabs, no OpenAI TTS). Audio out disrupts busy office spaces and introduces 1.5–2.0s of latency. Pipo communicates exclusively through silent UI state mutations, tactile highlight rings (`ring-2 ring-emerald-400`), and a 5-second undoable visual toast.
   * Pipo NEVER dials customer phone numbers. Outbound voice calling is strictly isolated inside the Telephony Engine (`connectors/telephony/`). Pipo is strictly a staff productivity assistant.
   * Unit economics must remain locked at ~₹0.054 (5.4 paise) per command (Groq Whisper at ~₹0.034 + GPT-4o-mini at ~₹0.020) to sustain a 98% gross software margin.
2. **Zero-Trust Multi-Tenant Isolation:**
   * No API endpoint may ever accept or infer a `tenantId` from untrusted client inputs (`req.query.tenantId`, `req.body.tenantId`, or arbitrary headers) without cryptographically verifying that the authenticated JWT subject possesses valid tenant permissions.
   * All database queries for tenant-scoped collections MUST explicitly include `tenantId` in their query filter to leverage compound indexes and sharding routing.
3. **Webhook Ingress Decoupling:**
   * External webhooks (Meta Cloud API, Meta Lead Ads, Razorpay) must be acknowledged with HTTP 200 within 50ms of receipt. No external API calls (Meta media downloads, R2 storage uploads, Whisper transcription, or LLM parsing) may execute synchronously inside the ingress HTTP request loop.
4. **Prepaid Wallet Financial Durability:**
   * Outbound WhatsApp paid marketing templates (Meta standard cost ₹0.85+) and PSTN outbound calls (₹1.80/min) require pre-funded balance verification before dispatch. Every financial debit or credit must be recorded in an immutable `WalletTransaction` collection backed by ACID transaction semantics.
5. **Client/Server State Separation:**
   * Frontend views must not mix server-replicated state with ephemeral user interface state. Server cache is managed exclusively via TanStack Query v5 with optimistic updates and background synchronization; UI transient states (modals, active drawers, audio recording levels) are managed via Zustand.

---

## 2. Multi-Tenant Horizontal Scaling Architecture

### 2.1 Multi-Tenant Isolation Paradigm & Zero-Trust Scoping
Tharo Core adopts a **Logical Multi-Tenancy with Sharded Shared Storage** model. While all tenants operate within a shared compute cluster and shared MongoDB database, strict cryptographic and structural barriers enforce absolute data isolation:

```
┌───────────────────────────────────────────────────────────────────────────────┐
│                        TENANT ISOLATION BOUNDARIES                            │
├───────────────────────────────────────────────────────────────────────────────┤
│  1. Ingress Layer: JWT Verification -> Decodes tenantId, role, permissions    │
│  2. Middleware Layer: enforceTenantScope -> Injects verified req.tenantId     │
│  3. Model / Service Layer: Scopes all MongoDB queries by req.tenantId         │
│  4. Cache Layer: Redis keys strictly namespaced: cache:{tenantId}:{resource} │
│  5. Real-Time Layer: Pusher private channels: private-tenant-{tenantId}       │
└───────────────────────────────────────────────────────────────────────────────┘
```

#### Multi-Tenant Data Scoping Rules:
* **Tenant Root Entity (`Tenant`):** Contains organizational metadata, billing tier (`STARTER`, `PRO`, `BUSINESS`, `ENTERPRISE`), WhatsApp channel credentials, vertical adapter configurations (`CLINIC`, `REALTY`, `SALON`), and wallet balance.
* **Child Operational Collections:** Every operational document (`Customer`, `Message`, `ScheduledMessage`, `SlotReservation`, `ConversationSession`, `MetaTemplate`, `Workflow`, `WalletTransaction`) includes a required, indexed `tenantId: mongoose.Schema.Types.ObjectId` referencing the root `Tenant`.
* **Unique Constraints:** Natural unique identifiers (such as a customer's phone number) are constrained per tenant rather than globally:
  ```typescript
  CustomerSchema.index({ tenantId: 1, phone: 1 }, { unique: true });
  ```
  This allows the same phone number to exist across distinct clinics or brokerages without collision.

### 2.2 Security Remediation: Scoped Tenant Context Middleware
During our architectural survey of `kernel-os/src/core/messaging/customerRouter.ts:23-35`, an authorization vulnerability was discovered:
```typescript
// VULNERABLE IMPLEMENTATION IN CURRENT CODEBASE:
async function getTenantId(req: Request): Promise<string | null> {
  const candidate = (req.query.tenantId as string) || 
                    (req.body?.tenantId as string) || 
                    (req.headers['x-tenant-id'] as string) || 
                    req.user?.tenantId;
  if (candidate) return candidate;
  ...
}
```
Any authenticated user from Tenant A could supply `?tenantId=Tenant_B_Id` and view private customer records, medical notes, or conversation histories of Tenant B.

#### Enterprise Zero-Trust Context Guard:
The legacy `getTenantId` helper must be deprecated and replaced by an authoritative Express middleware:

```typescript
// kernel-os/src/core/auth/enforceTenantScope.ts
import { Request, Response, NextFunction } from 'express';

export interface AuthenticatedTenantRequest extends Request {
  tenantId: string;
  user: {
    userId: string;
    email: string;
    role: 'SUPER_ADMIN' | 'TENANT_ADMIN' | 'AGENT' | 'VIEWER';
    tenantId: string;
    branchId?: string;
  };
}

export function enforceTenantScope(
  req: Request, 
  res: Response, 
  next: NextFunction
): void {
  const user = req.user;
  if (!user || !user.tenantId) {
    res.status(401).json({
      error: 'UNAUTHORIZED',
      message: 'Authentication token is missing, invalid, or has no tenant claim'
    });
    return;
  }

  // Handle SUPER_ADMIN impersonation or administrative access
  if (user.role === 'SUPER_ADMIN') {
    const requestedTenant = (req.headers['x-tenant-id'] as string) || 
                            (req.query.tenantId as string);
    (req as AuthenticatedTenantRequest).tenantId = requestedTenant || user.tenantId;
    return next();
  }

  // STRICT ZERO-TRUST GUARD:
  // Reject any attempt by non-superadmins to supply a divergent tenantId
  const candidateTenant = (req.headers['x-tenant-id'] as string) || 
                          (req.query.tenantId as string) || 
                          req.body?.tenantId;

  if (candidateTenant && candidateTenant !== user.tenantId) {
    res.status(403).json({
      error: 'TENANT_ACCESS_DENIED',
      message: 'Access denied: token tenant scope does not match requested tenant'
    });
    return;
  }

  // Bind the verified tenantId directly to the request object
  (req as AuthenticatedTenantRequest).tenantId = user.tenantId;
  next();
}
```

### 2.3 Dynamic Tenant & Channel Routing Engine
Enterprise deployments require two dynamic routing paths:
1. **Dynamic Subdomain Resolution (Frontend & API Ingress):**
   Incoming web traffic on custom domains (e.g. `apex-dental.tharo.tech` or `sobha-realty.tharo.tech`) is resolved at the Edge Gateway via Cloudflare Workers / Next.js Middleware. The domain slug is extracted, matched against Redis key `cache:domain:{slug}`, and converted into a `tenantSlug`. The backend hydrates the organization’s vertical adapter and theme configuration.
2. **Sub-Millisecond Phone-to-Tenant Channel Resolution (Inbound Webhooks):**
   Meta WhatsApp Cloud API delivers webhooks with an envelope containing `entry[0].changes[0].value.metadata.phone_number_id`. To avoid querying MongoDB on every inbound message, the resolution executes via an optimized two-tier cache:

```typescript
// kernel-os/src/core/tenant/channelResolver.ts
import { redisClient } from '../resilience/redisClient';
import { Tenant, ITenant } from './Tenant';

const CHANNEL_CACHE_PREFIX = 'cache:tenant:phone:';
const CHANNEL_CACHE_TTL = 300; // 5 minutes

export async function resolveTenantFromPhoneId(
  phoneNumberId: string
): Promise<ITenant | null> {
  const cacheKey = `${CHANNEL_CACHE_PREFIX}${phoneNumberId}`;
  
  // Tier 1: Redis In-Memory Lookup (< 0.8ms)
  try {
    const cachedTenant = await redisClient.get(cacheKey);
    if (cachedTenant) {
      return JSON.parse(cachedTenant) as ITenant;
    }
  } catch (err) {
    console.warn(`[ChannelResolver] Redis get failed for ${phoneNumberId}:`, err);
  }

  // Tier 2: MongoDB Primary Query (Indexed Fallback)
  const tenant = await Tenant.findOne({
    'channels.phoneNumberId': phoneNumberId,
    isActive: true
  }).lean();

  if (tenant) {
    try {
      await redisClient.set(cacheKey, JSON.stringify(tenant), 'EX', CHANNEL_CACHE_TTL);
    } catch (err) {
      console.warn(`[ChannelResolver] Redis set failed for ${phoneNumberId}:`, err);
    }
  }

  return tenant;
}
```

### 2.4 Multi-Number WhatsApp Enterprise Hub Architecture
Enterprise clients (e.g., hospital networks, multi-branch clinics) manage 5 to 50+ WhatsApp business phone numbers across regional locations under a single billing umbrella.

```
┌────────────────────────────────────────────────────────────────────────────────────────┐
│                      ENTERPRISE MULTI-NUMBER CHANNEL TOPOLOGY                          │
├────────────────────────────────────────────────────────────────────────────────────────┤
│                                  TENANT ROOT ENTITY                                    │
│                         Organization: "Apex Healthcare Group"                          │
│                                                                                        │
│  ┌───────────────────────┐ ┌───────────────────────┐ ┌──────────────────────────────┐  │
│  │ Channel: Bandra Clinic│ │ Channel: Andheri Cent.│ │ Channel: Tele-Consult Hub    │  │
│  │ WABA ID: 109283741    │ │ WABA ID: 109283742    │ │ WABA ID: 109283743           │  │
│  │ Phone: +91 98200 11111│ │ Phone: +91 98200 22222│ │ Phone: +91 98200 33333       │  │
│  │ Tier: TIER_100K (250/s│ │ Tier: TIER_10K (80/s) │ │ Tier: TIER_10K (80/s)        │  │
│  │ Branch ID: br_mum_01  │ │ Branch ID: br_mum_02  │ │ Branch ID: br_central        │  │
│  │ Assigned Queue: q_ban │ │ Assigned Queue: q_and │ │ Assigned Queue: q_tele       │  │
│  └───────────────────────┘ └───────────────────────┘ └──────────────────────────────┘  │
└────────────────────────────────────────────────────────────────────────────────────────┘
```

#### Channel Model Schema (`kernel-os/src/core/tenant/Tenant.ts`):
Each channel in `channels[]` encapsulates:
* `channelId`: UUID assigned to the branch channel.
* `phoneNumberId`: Meta Graph API Phone Number ID.
* `displayPhoneNumber`: E.164 formatted string (`+919820011111`).
* `verifiedName`: Meta verified display name ("Apex Dental Bandra").
* `qualityRating`: Current Meta health status (`GREEN`, `YELLOW`, `RED`).
* `tier`: Rate limit ceiling (`TIER_250`, `TIER_1K`, `TIER_10K`, `TIER_100K`, `TIER_UNLIMITED`).
* `circuitBreaker`: Half-open / Tripped state tracking Meta API error conditions.
* `branchId`: Scoped location identifier for staff assignment.

### 2.5 Role-Based Access Control (RBAC) & Boundary Matrix
Enterprise organizations require granular privilege separation to prevent junior staff or external contractors from initiating destructive actions:

| Operation / Scope | SUPER_ADMIN | TENANT_ADMIN | AGENT / CLINICIAN | VIEWER / ANALYST |
|---|:---:|:---:|:---:|:---:|
| **Platform Management & Billing Overrides** | Yes | No | No | No |
| **Manage WhatsApp Channels & Meta Tokens** | Yes | Yes | No | No |
| **Recharge Prepaid Wallet & View Ledger** | Yes | Yes | No | Read-Only |
| **Trigger Bulk Broadcast Campaigns** | Yes | Yes | No | No |
| **Modify Automation Workflows & Bot Logic** | Yes | Yes | No | No |
| **Live Chat Send / Receive WhatsApp** | Yes | Yes | Yes | No |
| **Execute Pipo Voice Commands & Slot Holds** | Yes | Yes | Yes | No |
| **Customer EHR / CRM Field Edits** | Yes | Yes | Yes | No |
| **View Customer Conversations & Analytics** | Yes | Yes | Yes | Yes |
| **Audit Logs & DLQ Inspection** | Yes | Yes | No | Read-Only |

### 2.6 Distributed Ingress Rate Limiting & Tier Enforcement
In a multi-node cluster, in-memory rate limiters (`express-rate-limit` using `MemoryStore`) fail because traffic is distributed across multiple Node.js instances. Attackers or runaway webhook loops can deliver 4x to 8x the configured threshold.

#### Redis-Backed Sliding-Window Limiter:
All ingress rate limiting transitions to a distributed Redis sliding-window counter implemented via `rate-limit-redis` connected to the primary Redis cluster:

```typescript
// kernel-os/src/core/resilience/distributedLimiter.ts
import rateLimit from 'express-rate-limit';
import RedisStore from 'rate-limit-redis';
import { redisClient } from './redisClient';

export const createDistributedLimiter = (
  windowMs: number, 
  max: number, 
  prefix: string
) => {
  return rateLimit({
    windowMs,
    max,
    standardHeaders: true,
    legacyHeaders: false,
    store: new RedisStore({
      // @ts-expect-error - ioredis type compatibility
      sendCommand: (...args: string[]) => redisClient.call(...args),
      prefix: `rl:${prefix}:`
    }),
    message: {
      error: 'RATE_LIMIT_EXCEEDED',
      message: `Too many requests for ${prefix}. Please back off and retry later.`
    }
  });
};

// Distributed Ingress Gates:
export const apiGatewayLimiter = createDistributedLimiter(60 * 1000, 1000, 'api');
export const authEndpointLimiter = createDistributedLimiter(15 * 60 * 1000, 20, 'auth');
export const webhookIngressLimiter = createDistributedLimiter(1000, 500, 'webhook');
```

---

## 3. Queue & Event Architecture (BullMQ & Webhook Streaming)

### 3.1 Limitations of Synchronous Ingestion & Scatter-Gather Cron Polling
Our technical investigation of `kernel-os` revealed two critical concurrency and scalability bottlenecks:

1. **In-Process Webhook Processing Saturation (`webhookRouter.ts:550-576`):**
   Although Express acknowledges HTTP 200 early, `processWebhookPayload` runs directly in the Node.js event loop. For incoming voice notes, images, and documents, it synchronously triggers:
   * Binary download from Meta Cloud API
   * Streaming upload to Cloudflare R2
   * External HTTP request to Groq Cloud Whisper API (10s timeout)
   * NLP intent extraction and LLM AI receptionist generation
   Under a sudden burst of 300 voice notes, the single-threaded Node.js event loop experiences severe thread pool starvation, causing API response times to spike from 20ms to >15,000ms.
2. **MongoDB Cron Polling Bottleneck & Cluster-Wide Scatter-Gather (`dispatchEngine.ts:16-170`):**
   Scheduled messages, reminders, and broadcast campaigns rely on an external cron service pinging `POST /api/cron/dispatch` every 60 seconds. The handler runs `ScheduledMessage.find({ status: 'pending', scheduledAt: { $lte: now } }).sort({ scheduledAt: 1 }).limit(50)` and executes outbound Meta API calls serially with a 50ms delay.
   * **Throughput Ceiling:** Max 50 messages/minute (3,000 messages/hour).
   * **Campaign Starvation:** An enterprise broadcast of 50,000 messages takes over 16 hours.
   * **Head-of-Line Blocking:** A massive marketing broadcast from Tenant A delays urgent 2-factor OTPs or clinic appointment reminders for Tenant B.
   * **100% Shard Scatter-Gather Overhead:** Because this cron query omits `tenantId`, in a sharded MongoDB cluster `mongos` broadcasts this un-scoped scan to **100% of shards in the cluster** every 60 seconds. This rapidly exhausts WiredTiger read tickets, causes lock contention, and wastes significant database CPU.

#### Scatter-Gather Elimination Architecture (Push Model via BullMQ Delayed Queues):
To eliminate un-scoped database polling across shards, Tharo Core transitions all scheduled executions from polling cron to an event-driven **Push Architecture**:
* **Enqueue Time (Single-Shard Targeted Write):** When a user or workflow schedules a message or appointment reminder, the system persists the document with `tenantId` in MongoDB:
  ```typescript
  const scheduledDoc = await ScheduledMessage.create({
    tenantId,
    customerId,
    scheduledAt,
    status: 'scheduled',
    payload
  });
  const delayMs = Math.max(0, scheduledAt.getTime() - Date.now());
  await scheduledDispatchQueue.add(
    'dispatch-scheduled-job',
    { tenantId, scheduledMessageId: scheduledDoc._id },
    { delay: delayMs, jobId: `sched:${tenantId}:${scheduledDoc._id}` }
  );
  ```
* **Execution Time (Single-Shard Targeted Read - 0% Scatter-Gather):** When the BullMQ delay timer fires, the worker executes:
  ```typescript
  const msg = await ScheduledMessage.findOne({
    tenantId: job.data.tenantId,
    _id: job.data.scheduledMessageId
  });
  ```
  Because both `tenantId` and `_id` are supplied, `mongos` routes the read directly to the exact target shard chunk. Cross-shard scatter-gather overhead is **0%**.
* **Tenant-Scoped Reconciliation Engine:** To recover orphan jobs after catastrophic Redis restarts, an hourly maintenance worker iterates active tenants (`for (const tenant of activeTenants)`), executing strictly tenant-scoped queries: `ScheduledMessage.find({ tenantId: tenant._id, status: 'scheduled', scheduledAt: { $lte: recoveryWindow } })`.

---

### 3.2 BullMQ Distributed Queue Topology, Ingress Guard & CoEx Detection
To solve these bottlenecks, the platform implements a segregated, multi-queue topology utilizing **BullMQ** over Redis:

```
┌────────────────────────────────────────────────────────────────────────────────────────┐
│                              BULLMQ QUEUE ARCHITECTURE                                 │
├────────────────────────────────────────────────────────────────────────────────────────┤
│                                                                                        │
│   1. webhook-inbound-queue                                                             │
│      • Ingress Producer: Express webhook router with Synchronous HMAC Guard (< 0.5ms)   │
│      • Ingress Durability: Redis Sentinel offline buffer + Local WAL failover buffer    │
│      • Workers: 50 concurrent | Rate: 1,000 jobs/sec                                   │
│      • Responsibility: Unpack wamid, CoEx is_echo detection, route to voice/message    │
│                                                                                        │
│   2. message-dispatch-high-priority                                                    │
│      • Workload: OTPs, Password Resets, 15m Slot Reminders, Live Agent Replies         │
│      • Workers: 100 concurrent | Strict FIFO | Reserved 20% Meta Tier Headroom         │
│                                                                                        │
│   3. message-dispatch-bulk-campaign                                                    │
│      • Workload: Marketing Drips, Broadcast Blasts, Festival Offers                    │
│      • Workers: 50 concurrent | Fair-Share Parent/Child Pools per Tenant               │
│      • Rate Governed: Dynamic Leaky Bucket capped at 80% Meta Tier Limit               │
│                                                                                        │
│   4. voice-transcription-queue                                                         │
│      • Workload: Inbound Audio Voice Notes, Telephony Call Recordings                  │
│      • Workers: 25 concurrent | Concurrency bound by Groq 900 RPM upstream bucket     │
│      • Tasks: Stream audio to Cloudflare R2 (stream.pipeline) -> Groq Whisper -> DB   │
│                                                                                        │
│   5. meta-ads-leadgen-queue                                                            │
│      • Workload: Meta Lead Ad webhooks -> CRM Lead Creation -> CAPI Conversion         │
│      • Workers: 20 concurrent | < 3s SLA to dispatch WhatsApp Speed-to-Lead template   │
│                                                                                        │
│   6. dead-letter-queue (DLQ)                                                           │
│      • Workload: Exhausted jobs exceeding 5 retry attempts                             │
│      • Storage: Redis DLQ + Persisted to WebhookDeadLetter MongoDB collection          │
│      • Management: Exposes /api/admin/dlq/replay with root-cause diagnostic metadata   │
│                                                                                        │
└────────────────────────────────────────────────────────────────────────────────────────┘
```

#### Synchronous Express Ingress HMAC Guard (<0.5ms):
In high-scale enterprise deployments, deferring HMAC-SHA256 signature verification to asynchronous background workers creates a severe denial-of-service vulnerability: an unauthenticated attacker could flood the public Express webhook endpoint with millions of bogus payloads, saturating Redis queues and causing out-of-memory (OOM) failures before signatures are ever evaluated.

Tharo Core executes cryptographic signature verification **synchronously in Express middleware** before any job is pushed to Redis or acknowledged to Meta:
* **Timing-Safe Evaluation:** Computes HMAC-SHA256 over the raw request buffer using `crypto.createHmac('sha256', META_APP_SECRET)` and verifies against `X-Hub-Signature-256` using `crypto.timingSafeEqual` in `< 0.5ms`.
* **Immediate Rejection:** Any request with a missing, malformed, or invalid signature is rejected immediately with **HTTP 401 Unauthorized**, ensuring zero unauthenticated bytes ever enter Redis memory or BullMQ queues.

```typescript
// kernel-os/src/core/webhook/webhookIngressGuard.ts
import { Request, Response, NextFunction } from 'express';
import crypto from 'crypto';

export function synchronousWebhookHmacGuard(req: Request, res: Response, next: NextFunction) {
  const signature = req.headers['x-hub-signature-256'] as string;
  const appSecret = process.env.META_APP_SECRET;

  if (!appSecret) {
    if (process.env.NODE_ENV === 'production') {
      return res.status(500).json({ error: 'META_APP_SECRET is required in production' });
    }
    return next();
  }

  if (!signature || !signature.startsWith('sha256=')) {
    return res.status(401).json({ error: 'Missing or malformed X-Hub-Signature-256 header' });
  }

  const rawBody = (req as any).rawBody || JSON.stringify(req.body);
  const expectedHash = crypto.createHmac('sha256', appSecret).update(rawBody).digest('hex');
  const expectedSignature = `sha256=${expectedHash}`;

  const sigBuffer = Buffer.from(signature);
  const expectedBuffer = Buffer.from(expectedSignature);

  if (sigBuffer.length !== expectedBuffer.length || !crypto.timingSafeEqual(sigBuffer, expectedBuffer)) {
    return res.status(401).json({ error: 'Invalid HMAC-SHA256 signature' });
  }

  next();
}
```

#### CoEx Human Takeover Locks (Meta Mobile `is_echo: true`):
In dental clinics, salons, and enterprise sales teams, clinicians and business owners frequently reply to customers directly from personal smartphones running the native WhatsApp Business mobile app. Under Meta Cloud API, these outbound mobile messages generate inbound webhooks with `messageObj.is_echo: true`.

Without native CoEx handling, the automated AI receptionist talks over human staff, sending robotic follow-ups while the clinician is in the middle of a diagnostic dialogue.

**The CoEx Webhook Pipeline (`webhook-inbound-queue`):**
1. **Echo Detection:** The inbound worker inspects `messageObj.is_echo === true`.
2. **45-Minute Bot Snooze:** Atomically sets `Customer.botMutedUntil = new Date(Date.now() + 45 * 60 * 1000)` and `Customer.chatStatus = 'open'`.
3. **Audit Trail Persistence:** Persists the message in MongoDB with `senderType: 'coex_mobile_app'`, preserving conversation history for web dashboard operators.
4. **Pusher Real-Time Broadcast:** Emits `customer:coex_takeover` to the tenant workspace with `botMutedUntil` timestamp.
5. **AI Auto-Reply Suppression:** When subsequent customer messages arrive, `aiReplyEngine.ts` checks:
   ```typescript
   if (customer.botMutedUntil && new Date(customer.botMutedUntil) > now) {
     const minutesLeft = Math.ceil((new Date(customer.botMutedUntil).getTime() - now.getTime()) / (60 * 1000));
     return { replied: false, reason: `CoEx bot muted for human staff (${minutesLeft} mins remaining)` };
   }
   ```
6. **Live UI Alert Banner:** Next.js renders `CoExTakeoverBanner` across the active chat thread, displaying the countdown and providing a 1-click `[Resume Bot Now]` CTA that invokes `POST /api/customers/:id/resume-bot`.

#### Redis Sentinel Failover Durability & Express WAL Buffer:
During Redis Sentinel or Multi-AZ failovers (typically 3–5 seconds), default client configurations with `enableOfflineQueue: false` reject incoming commands immediately. If the Express webhook handler returns HTTP 200 before confirmed enqueueing, dropped messages are never redelivered by Meta, resulting in permanent customer data loss.

Tharo Core implements a 2-tier failover durability guarantee:
1. **Client Resiliency Settings:** `ioredis` is explicitly configured with `enableOfflineQueue: true` and `maxRetriesPerRequest: null` (strictly required by BullMQ to queue operations in memory during reconnect).
2. **Local Write-Ahead Log (WAL) Buffer:** If Redis is completely unreachable or the offline queue threshold (10,000 commands) is breached, the Express ingress producer diverts incoming webhooks to a fast local append-only log (`.wal/webhook_ingress.wal`). Express responds HTTP 200 only after successful Redis queuing or WAL flush. Upon Redis reconnection, an internal background daemon drains the WAL back into `webhook-inbound-queue`.
```

### 3.3 Strongly-Typed Job Payload Schemas
All BullMQ queues enforce strict TypeScript payload definitions:

```typescript
// kernel-os/src/core/queue/queuePayloads.ts

export interface IWebhookJobPayload {
  jobId: string;
  source: 'meta_whatsapp' | 'meta_leadgen' | 'razorpay';
  receivedAt: number;
  rawPayload: any;
  headers: Record<string, string>;
  signature: string;
}

export interface IMessageDispatchJobPayload {
  tenantId: string;
  channelId: string;
  phoneNumberId: string;
  customerId: string;
  priority: 'CRITICAL' | 'STANDARD' | 'BULK';
  recipientPhone: string;
  payloadType: 'text' | 'template' | 'interactive' | 'media';
  messageData: {
    templateName?: string;
    templateLanguage?: string;
    templateParams?: string[];
    customText?: string;
    mediaUrl?: string;
    interactive?: Record<string, any>;
  };
  retryCount: number;
  idempotencyKey: string;
  scheduledFor?: number;
  campaignId?: string;
}

export interface IAudioTranscriptionJobPayload {
  tenantId: string;
  customerId: string;
  whatsappMessageId: string;
  mediaId: string;
  mimeType: string;
  channelAccessToken: string;
  customerPhone: string;
  audioDurationSeconds?: number;
  source: 'whatsapp_voice_note' | 'telephony_recording' | 'pipo_copilot';
}

export interface IMetaLeadGenJobPayload {
  leadgenId: string;
  pageId: string;
  formId: string;
  createdTime: number;
  tenantId?: string;
}

export interface IDLQJobPayload {
  originalQueue: string;
  originalPayload: any;
  failedReason: string;
  errorStack?: string;
  errorCode?: string;
  failedAt: number;
  attemptsMade: number;
}
```

### 3.4 Concurrency Bounds, Worker Scaling & Headroom-Aware Meta Tier Pacing
Meta Cloud API enforces strict tier-based rate limits on outbound messaging for each verified phone number. Sending above the tier limit results in HTTP 429 and error `130429 (Rate limit hit)`.

#### Tier Pacing Bounds:
* `TIER_250`: 5 messages / sec (Max 250 unique contacts per 24 hours)
* `TIER_1K`: 20 messages / sec (Max 1,000 unique contacts per 24 hours)
* `TIER_10K`: 80 messages / sec (Max 10,000 unique contacts per 24 hours)
* `TIER_100K`: 250 messages / sec (Max 100,000 unique contacts per 24 hours)
* `TIER_UNLIMITED`: 500 messages / sec (Unlimited unique contacts per 24 hours)

#### Priority Queue Pacing with 20% Reserved Headroom:
Meta rate limits apply across the entire WhatsApp Business Account (WABA) phone number, irrespective of whether a message originates from a marketing broadcast or a 2-factor authentication trigger. If bulk marketing workers are allowed to consume 100% of the tier limit (e.g. 80 msg/sec on `TIER_10K`), concurrent unthrottled OTPs or password resets drive egress to 95+ msg/sec, triggering catastrophic HTTP 429 cascades and delaying critical customer OTPs.

To prevent broadcast starvation of transactional traffic, Tharo Core enforces an architectural split:
* **80% Maximum Capacity for Bulk Campaigns:** Bulk marketing workers can only fill the leaky bucket up to 80% capacity (e.g. 64 msg/sec for `TIER_10K`).
* **20% Dedicated Headroom for High-Priority Traffic:** The remaining 20% capacity (e.g. 16 msg/sec for `TIER_10K`) is strictly reserved for `message-dispatch-high-priority` (OTPs, slot holds, live agent replies). High-priority jobs acquire tokens instantly without queueing behind marketing campaigns.

#### Distributed Leaky Bucket Pacer with Headroom Awareness (Redis Lua):
Instead of sleeping within application threads, outbound workers acquire dispatch tokens atomically via a headroom-aware Redis Lua script:

```lua
-- scripts/acquire_token_with_headroom.lua
-- KEYS[1]: rate:bucket:{channelId}
-- ARGV[1]: total_capacity (e.g. 80)
-- ARGV[2]: leak_rate (e.g. 80)
-- ARGV[3]: now_epoch_ms
-- ARGV[4]: is_priority ('1' or '0')
-- ARGV[5]: reserved_headroom (e.g. 16)

local key = KEYS[1]
local capacity = tonumber(ARGV[1])
local leak_rate = tonumber(ARGV[2])
local now = tonumber(ARGV[3])
local is_priority = tonumber(ARGV[4]) == 1
local reserved_headroom = tonumber(ARGV[5])

local data = redis.call('HMGET', key, 'water', 'last_leak')
local water = tonumber(data[1]) or 0
local last_leak = tonumber(data[2]) or now

-- Leak accumulated water based on elapsed time
local delta = math.max(0, now - last_leak)
local leaked = (delta / 1000) * leak_rate
water = math.max(0, water - leaked)

-- Bulk campaigns are throttled to (capacity - reserved_headroom)
local effective_capacity = capacity
if not is_priority then
    effective_capacity = capacity - reserved_headroom
end

if water < effective_capacity then
    water = water + 1
    redis.call('HMSET', key, 'water', water, 'last_leak', now)
    redis.call('EXPIRE', key, 60)
    return 0 -- Token granted immediately
else
    local wait_ms = math.ceil(((water - effective_capacity + 1) / leak_rate) * 1000)
    return wait_ms -- Wait time before token becomes available
end
```

---

### 3.5 Execution-Time Smart 24h Window Interceptor & Wallet Ledger Debit

#### Architectural Design & Problem Statement:
Under Meta Cloud API pricing rules, sending an approved Meta HSM Template outside the 24-hour service window incurs a paid marketing fee (~₹0.85 in India). However, if the customer has messaged the business within the preceding 24 hours, sending standard free-form text incurs **₹0.00** conversation charge. 

Evaluating the 24-hour customer window at job enqueue time produces severe financial and operational defects:
* If a customer replies while a bulk campaign job sits in the BullMQ queue, sending the pre-compiled template payload wastes ₹0.85 per recipient.
* Conversely, if an open window expires while a free-text job sits in the queue, Meta rejects the payload with error `131047 (Message failed to send because more than 24 hours have passed)`.

Therefore, Tharo Core mandates that **Smart Interception, Template-to-Free-Text Conversion, and Wallet Pre-Flight Checks must execute at runtime inside the BullMQ worker**, immediately preceding the Meta Graph API HTTP call.

```
[BullMQ Worker Dequeues Job]
             │
             ▼
[Query Customer.lastMessageReceivedAt (Mongo / Redis Read-Through)]
             │
    ┌────────┴────────────────────────────────────────┐
    ▼                                                 ▼
[hoursSince < 24: WINDOW OPEN]          [hoursSince >= 24: WINDOW CLOSED]
    │                                                 │
    ├─ If templateName provided:                      ├─ Verify tenant.wallet.balance >= 0.85
    │  1. Fetch MetaTemplate copy                     │  (If balance < 0.85: throw INSUFFICIENT_CREDITS)
    │  2. Regex variable substitution:                ├─ Check template not PAUSED / REJECTED
    │     text.replace(/\{\{N\}\}/g, param)           ├─ Auto-pad missing params with '-' to
    │  3. Attach *HEADER* and _FOOTER_                   satisfy templateDoc.bodyVariableCount
    │  4. Convert payload to 'text' (Free-Form)       ├─ Format as paid 'template' payload
    │  5. Meta dispatch cost: ₹0.00                   ├─ Dispatch to Meta Graph API
    │  6. Metric: savings:window_interception_inr +0.85 ├─ Execute atomic ACID debit on WalletTransaction
    ▼                                                 ▼
[Dispatch to Meta Graph API]            [Record ₹0.85 Ledger Debit & Update Message]
```

#### Production Worker Pipeline Blueprint:
```typescript
// kernel-os/src/core/queue/workers/messageDispatchWorker.ts
import { Job } from 'bullmq';
import { Customer } from '../../messaging/Customer';
import { MetaTemplate } from '../../messaging/MetaTemplate';
import { Tenant } from '../../tenant/Tenant';
import { debitTenantWallet } from '../../billing/walletService';
import { redisClient } from '../../resilience/redisClient';
import { checkChannelCircuit, tripChannelCircuit } from '../../resilience/channelCircuitBreaker';
import { IMessageDispatchJobPayload } from '../queuePayloads';

export async function processMessageDispatchJob(job: Job<IMessageDispatchJobPayload>) {
  const { tenantId, channelId, phoneNumberId, customerId, messageData, recipientPhone } = job.data;
  
  // 1. Channel Circuit Breaker Guard (Prevents multi-tenant queue pause DoS)
  const circuit = await checkChannelCircuit(phoneNumberId);
  if (!circuit.canProceed) {
    // Delay job by 60 seconds; do not invoke Meta API while channel circuit is OPEN
    await job.moveToDelayed(Date.now() + 60000, job.token);
    return;
  }

  // 2. Runtime 24h Window Check at Execution Time
  const customer = await Customer.findOne({ _id: customerId, tenantId }).select('lastMessageReceivedAt phone');
  const now = Date.now();
  const lastReceived = customer?.lastMessageReceivedAt ? new Date(customer.lastMessageReceivedAt).getTime() : 0;
  const hoursSince = (now - lastReceived) / (1000 * 60 * 60);
  const isWindowOpen = hoursSince < 24;

  let outboundPayload: any = {
    messaging_product: 'whatsapp',
    recipient_type: 'individual',
    to: recipientPhone
  };
  let sendAsFreeForm = isWindowOpen;
  let finalContent = messageData.customText || '';

  // 3. Dynamic Conversion: Template to Free-Form (Saving ₹0.85)
  if (isWindowOpen && messageData.templateName) {
    const templateDoc = await MetaTemplate.findOne({
      tenantId,
      name: messageData.templateName,
      status: { $in: ['APPROVED', 'PENDING'] }
    });

    if (templateDoc) {
      const bodyComp = templateDoc.components?.find((c: any) => c.type === 'BODY');
      let text = bodyComp?.text || '';
      (messageData.templateParams || []).forEach((param, idx) => {
        text = text.replace(new RegExp(`\\{\\{${idx + 1}\\}\\}`, 'g'), param);
      });
      const headerComp = templateDoc.components?.find((c: any) => c.type === 'HEADER');
      if (headerComp?.text) text = `*${headerComp.text}*\n\n` + text;
      const footerComp = templateDoc.components?.find((c: any) => c.type === 'FOOTER');
      if (footerComp?.text) text = text + `\n\n_${footerComp.text}_`;

      outboundPayload.type = 'text';
      outboundPayload.text = { body: text };
      finalContent = text;
      
      // Track cost optimization telemetry in Redis
      await redisClient.incrbyfloat('telemetry:savings:window_interception_inr', 0.85);
    }
  } else if (!isWindowOpen && messageData.templateName) {
    // 4. Paid Template Path: Pre-flight Balance Guard & Parameter Auto-Padding
    const tenant = await Tenant.findById(tenantId).select('wallet');
    const ESTIMATED_TEMPLATE_COST = 0.85;
    if (!tenant || tenant.wallet.balance < ESTIMATED_TEMPLATE_COST) {
      throw new Error(`INSUFFICIENT_CREDITS: Balance ₹${tenant?.wallet.balance.toFixed(2) || 0} < ₹${ESTIMATED_TEMPLATE_COST}`);
    }

    const templateDoc = await MetaTemplate.findOne({ tenantId, name: messageData.templateName });
    if (templateDoc?.status === 'PAUSED' || templateDoc?.status === 'REJECTED') {
      throw new Error(`Template "${messageData.templateName}" is ${templateDoc.status}`);
    }

    // Auto-pad missing params with '-' to satisfy bodyVariableCount and prevent Meta 132015 error
    const params = [...(messageData.templateParams || [])];
    const requiredVars = templateDoc?.bodyVariableCount || 0;
    while (params.length < requiredVars) {
      params.push('-');
    }

    outboundPayload.type = 'template';
    outboundPayload.template = {
      name: messageData.templateName,
      language: { code: messageData.templateLanguage || 'en' },
      components: params.length > 0 ? [{
        type: 'body',
        parameters: params.map(val => ({ type: 'text', text: String(val).slice(0, 1024) }))
      }] : []
    };
    finalContent = `[Template: ${messageData.templateName}] ${params.join(' | ')}`;
  }

  // 5. Dispatch via Meta Graph API with Tier Headroom Pacing
  try {
    const wamid = await dispatchToGraphApiWithTierPacing(phoneNumberId, outboundPayload, job.data.priority === 'CRITICAL');

    // 6. ACID Wallet Ledger Debit if Dispatched as Paid Template
    if (!sendAsFreeForm && messageData.templateName) {
      await debitTenantWallet({
        tenantId,
        amount: 0.85,
        description: `Template "${messageData.templateName}" sent to ${recipientPhone}`,
        reference: wamid,
        category: 'template_send'
      });
    }
  } catch (error: any) {
    // If Meta returns payment or account restriction errors, trip channel-scoped circuit breaker
    if (error.code === 131042 || error.code === 131031) {
      await tripChannelCircuit(tenantId, phoneNumberId, error.code, error.message);
    }
    throw error;
  }
}
```

---

### 3.6 Multi-Tenant Fair-Share Scheduling & Starvation Prevention
In a multi-tenant platform, a large tenant sending a 50,000-contact Diwali campaign must not delay a smaller tenant sending a dental appointment confirmation.

#### Architecture:
1. **Queue Segregation:** High-priority transactional traffic is routed to `message-dispatch-high-priority`, which is consumed by dedicated workers that never pull from the bulk queue.
2. **Fair-Share Tenant Buckets in Bulk Campaigns:** Bulk campaign jobs are queued under tenant-partitioned sub-streams or assigned a BullMQ groupId (`tenantId`). Workers pull jobs in a round-robin rotation across active tenant groups, ensuring every tenant with pending jobs receives equal slice allocations.

---

### 3.7 Resiliency Policies: Jittered Backoff & Channel-Scoped Circuit Breakers
Worker execution employs defense-in-depth error handling:

```
                  ┌──────────────────────────────────────────────┐
                  │           Worker Executes Job                │
                  └──────────────────────┬───────────────────────┘
                                         │
                         ┌───────────────┴───────────────┐
                         ▼                               ▼
                 [Success: HTTP 200]            [Meta Error / Exception]
                         │                               │
             ┌───────────┴───────────┐         ┌─────────┴─────────┐
             │ Update Message Status │         │ Classify Failure  │
             │ w: majority           │         └─────────┬─────────┘
             └───────────────────────┘                   │
                     ┌───────────────────────────────────┼───────────────────────────────────┐
                     ▼                                   ▼                                   ▼
          [Meta 429 / 130429 / 503]            [Meta 131042 / 131031]             [Meta 131026 / 1013]
          Transient Rate Limit                 Payment Issue / Banned             Invalid Phone / Unregistered
                     │                                   │                                   │
         ┌───────────┴───────────┐           ┌───────────┴───────────┐           ┌───────────┴───────────┐
         │ Exponential Backoff   │           │ Trip Channel Breaker  │           │ Non-Retriable Failure │
         │ with Full Jitter      │           │ (Channel Isolated)    │           │ Trigger Wallet Refund │
         │ (attempts: 5)         │           │ Alert Pusher & Admin  │           │ Update Customer Record│
         └───────────────────────┘           └───────────────────────┘           └───────────────────────┘
```

#### Exponential Backoff with Full Jitter Algorithm:
```typescript
export function calculateJitteredBackoff(
  attempt: number, 
  baseDelayMs = 1000, 
  maxDelayMs = 30000
): number {
  const exponential = Math.min(maxDelayMs, baseDelayMs * Math.pow(2, attempt));
  // Full jitter: uniformly distributed random delay between 0 and exponential
  return Math.floor(Math.random() * exponential);
}
```

#### Channel-Scoped Circuit Breakers (Prevent Multi-Tenant Queue Pause DoS):
In a shared multi-tenant worker architecture, executing `queue.pause()` when Meta returns payment or compliance restriction errors (`131042: Payment issue with WhatsApp Business Account` or `131031: Account locked`) causes a catastrophic global outage: **all outbound messages for all platform tenants freeze** whenever a single tenant experiences a billing failure.

Tharo Core eliminates this blast-radius defect by scoping circuit breakers **strictly per-channel/phone number**:
* **Redis Channel Circuit State:** Breaker state is stored in Redis under `circuit:breaker:channel:{phoneNumberId}`.
* **Non-Blocking Selective Job Deferral:** When a channel's circuit breaker trips to `OPEN`:
  1. The key is set with a 300-second TTL (5-minute cooldown).
  2. Workers encountering jobs for this `phoneNumberId` immediately defer them (`job.moveToDelayed(Date.now() + 60000)`) without attempting Meta Graph API calls.
  3. The worker immediately dequeues the next job in the queue, serving healthy tenants with zero delay.
  4. After 300 seconds, the breaker enters `HALF_OPEN`. The next job serves as a canary probe. If successful, the breaker resets to `CLOSED`; if failed, it trips for another 300 seconds.

```typescript
// kernel-os/src/core/resilience/channelCircuitBreaker.ts
import { redisClient } from './redisClient';
import { broadcastRealtimeEvent } from '../events/pusherService';

export type CircuitState = 'CLOSED' | 'OPEN' | 'HALF_OPEN';

export async function checkChannelCircuit(phoneNumberId: string): Promise<{ canProceed: boolean; state: CircuitState; reason?: string }> {
  const key = `circuit:breaker:channel:${phoneNumberId}`;
  const data = await redisClient.hgetall(key);

  if (!data || !data.state || data.state === 'CLOSED') {
    return { canProceed: true, state: 'CLOSED' };
  }

  if (data.state === 'OPEN') {
    return { canProceed: false, state: 'OPEN', reason: data.reason || 'Payment block or account restriction' };
  }

  // HALF_OPEN: Allow single probe job
  return { canProceed: true, state: 'HALF_OPEN' };
}

export async function tripChannelCircuit(
  tenantId: string, 
  phoneNumberId: string, 
  errorCode: number, 
  errorMessage: string
): Promise<void> {
  const key = `circuit:breaker:channel:${phoneNumberId}`;
  await redisClient.hmset(key, {
    state: 'OPEN',
    reason: `Meta Error ${errorCode}: ${errorMessage}`,
    trippedAt: Date.now()
  });
  await redisClient.expire(key, 300); // 5-minute cooldown before HALF_OPEN probe

  // Alert tenant dashboard in real time without pausing shared BullMQ queues
  await broadcastRealtimeEvent(tenantId, 'channel:circuit_tripped', {
    phoneNumberId,
    errorCode,
    errorMessage,
    cooldownSeconds: 300
  });
}
```

---

### 3.8 Webhook Dead-Letter Queue (DLQ) & Automated Replay Pipeline
When an inbound webhook or background job exhausts its maximum retry quota (5 attempts), BullMQ transitions the job to the Dead-Letter Queue.

#### DLQ Storage & Persistence:
1. The payload, error trace, incoming headers, and metadata are written to the `WebhookDeadLetter` MongoDB collection with a 7-day TTL index.
2. A high-priority Pusher event (`dlq:alert`) is emitted to the system monitoring dashboard.

#### Self-Healing & Diagnostic Replay API:
* `GET /api/admin/dlq`: List dead-letter jobs with filters by `tenantId`, `source`, `errorCode`, and date range.
* `POST /api/admin/dlq/replay`: Replays selected dead-letter IDs or an entire batch back into the ingestion queue.
* `DELETE /api/admin/dlq/:id`: Discards unresolvable or malicious payloads.

---

### 3.9 Voice Transcription Pipeline (Groq Whisper Quotas & R2 Vault Streaming)
Inbound WhatsApp voice notes (`.ogg` Opus) and outbound telephony call recordings undergo asynchronous transcription. Under enterprise surge traffic (e.g. 200 concurrent incoming voice notes), unthrottled workers can breach Groq Whisper API rate quotas (300–1,000 RPM) and cause worker heap exhaustion.

```
[Inbound Voice Note] ──► [webhook-inbound-queue] ──► [voice-transcription-queue]
                                                               │
        ┌─────────────────────────────────────────────────────┴───────────────────────────────────┐
        ▼                                                                                         ▼
[Cloudflare R2 Media Vault]                                                             [Groq Whisper API]
• Streams raw binary via stream.pipeline (<64KB heap)                                   • whisper-large-v3
• Stores permanently ($0 egress)                                                        • Governed by 900 RPM Token Bucket
• Generates public CDN URL                                                              • Latency: < 200 ms
        │                                                                                         │
        └──────────────────────────────────┬──────────────────────────────────────────────────────┘
                                           ▼
                       [Database & Event Pipeline]
                       • Updates Message.mediaUrl = R2_CDN_URL
                       • Updates Message.transcription = transcript
                       • Triggers Intent Classifier & Domain Adapter
                       • Emits Pusher 'message:updated' to UI
```

#### Upstream Quota Governance & Heap-Safe Stream Piping:
1. **Groq Whisper Token Bucket:** Outbound voice workers must acquire a token from `rate:groq:whisper` before dispatching to Groq Cloud. The bucket is clamped to **15 requests/sec (900 RPM)** with a per-phone concurrency cap of 6 transcriptions/min. If Groq returns HTTP 429, requests seamlessly fail over to a secondary multi-key pool or fallback provider (Deepgram Nova-2).
2. **Worker Heap-Safe Streaming (`stream.pipeline`):** In `r2StorageService.ts`, buffering full audio files in Node.js heap via `axios.get(..., { responseType: 'arraybuffer' })` consumes ~50MB of memory during 25 concurrent downloads. Tharo Core mandates native Node.js stream piping (`stream.pipeline(incomingMetaStream, r2UploadStream)`), keeping worker memory footprint under **64 KB per active voice stream**.

---

## 4. Database Scaling & Persistence Strategy (MongoDB & Redis)

### 4.1 MongoDB Atlas Sharding Architecture & Compound Hashed Shard Keys
As data accumulates across thousands of tenants, single replica set deployments face storage limits, IOPS saturation, and write lock contention.

#### Shard Key Strategy:
All high-velocity operational collections (`Messages`, `Customers`, `ScheduledMessages`, `WalletTransactions`) are partitioned using a **Compound Hashed Shard Key**:
```javascript
sh.shardCollection("tharo_production.messages", { tenantId: "hashed", _id: 1 })
sh.shardCollection("tharo_production.customers", { tenantId: "hashed", _id: 1 })
sh.shardCollection("tharo_production.scheduledmessages", { tenantId: "hashed", _id: 1 })
sh.shardCollection("tharo_production.wallettransactions", { tenantId: "hashed", _id: 1 })
```

#### Why Compound Hashed Sharding?
1. **Uniform Data Distribution:** Hashing `tenantId` guarantees that chunks are distributed uniformly across all shard nodes, preventing hotspotting on a single physical server even if one tenant generates 10x the traffic.
2. **Deterministic Shard Routing (No Scatter-Gather):** Because `tenantId` is hashed, every query that provides `tenantId` is routed directly to the single shard containing that tenant’s data. Cross-shard scatter-gather queries are eliminated.
3. **Monotonic Sequence Protection:** Appending `_id: 1` preserves insertion order locality within each tenant's shard chunk.

### 4.2 Enterprise Connection Pooling & Resiliency Settings
In `kernel-os/src/server.ts:834`, MongoDB was initialized with bare options:
`mongoose.connect(mongoUri, { serverSelectionTimeoutMS: 2000 })`. Under autoscaled container deployments (e.g. 20 ECS tasks), unconfigured connection pools quickly exhaust Atlas connection limits (e.g. 1,500 connections on M30), leading to connection refusal.

#### Standardized Production Mongoose Configuration:
```typescript
// kernel-os/src/core/database/mongooseConnection.ts
import mongoose from 'mongoose';

export async function connectEnterpriseMongo(uri: string): Promise<typeof mongoose> {
  const options: mongoose.ConnectOptions = {
    // Connection Pool Limits:
    maxPoolSize: 50,          // Maximum 50 sockets per container instance
    minPoolSize: 10,          // Pre-warm 10 sockets to eliminate cold-start handshake latency
    maxIdleTimeMS: 30000,     // Close idle connections after 30 seconds to reclaim memory
    
    // Timeouts:
    serverSelectionTimeoutMS: 5000, // Fail fast if cluster topology changes
    socketTimeoutMS: 45000,         // Prevent long-running queries from hanging sockets
    
    // Write Durability & Read Preference:
    w: 'majority',                  // Enforce write durability across majority of replica nodes
    journal: true,                  // Require on-disk journal commit before write ACK
    readPreference: 'secondaryPreferred', // Route analytics and chat history queries to secondaries
    readConcern: { level: 'local' },
    
    // Resiliency:
    retryWrites: true,
    retryReads: true,
    autoIndex: process.env.NODE_ENV !== 'production' // Disable automatic index builds in prod
  };

  return mongoose.connect(uri, options);
}
```

### 4.3 Comprehensive Indexing Strategy & Query Optimization Matrix
To eliminate in-memory sorting, un-indexed regex scans, and query timeouts, the database layer mandates the following indexing matrix:

| Collection | Compound Index Specification | Index Type | Query Target / Justification |
|---|---|---|---|
| `Customer` | `{ tenantId: 1, isDeleted: 1, lastInteraction: -1 }` | Compound B-Tree | Primary customer list in `ChatsView` (`GET /api/customers`). Eliminates in-memory sorting. |
| `Customer` | `{ tenantId: 1, chatStatus: 1, lastInteraction: -1 }` | Compound B-Tree | Filter tabs: `Open`, `Pending`, `Expired`, `Resolved` queues. |
| `Customer` | `{ tenantId: 1, tags: 1, lastInteraction: -1 }` | Multikey Compound | Campaign audience segment builder (`SegmentsView`). |
| `Customer` | `{ tenantId: 1, name: "text", phone: "text" }` | Text Index | High-speed search in customer drawer; replaces CPU-heavy `$regex` scans. |
| `Customer` | `{ tenantId: 1, phone: 1 }` | Unique Compound | Enforces unique phone per tenant while allowing multi-tenant reuse. |
| `Message` | `{ tenantId: 1, customerId: 1, createdAt: -1 }` | Compound B-Tree | Chat conversation history query (`GET /api/customers/:id/messages`). |
| `Message` | `{ tenantId: 1, whatsappMessageId: 1 }` | Compound B-Tree | Sub-millisecond lookup for Meta delivery/read status webhooks. |
| `Message` | `{ customerId: 1, tenantId: 1, isDeleted: 1, isInternalNote: 1, createdAt: -1 }` | Compound Covering | Fully covered aggregation pipeline for chat list preview snippet. |
| `ScheduledMessage`| `{ tenantId: 1, status: 1, scheduledAt: 1 }` | Compound B-Tree | BullMQ delayed worker scans and SLA breach checks. |
| `SlotReservation` | `{ tenantId: 1, resourceId: 1, startTime: 1, endTime: 1 }` | Unique Compound | Prevents double-booking race conditions across calendar slots. |
| `WalletTransaction` | `{ tenantId: 1, createdAt: -1 }` | Compound B-Tree | Tenant financial statement and billing ledger views. |
| `WebhookDeadLetter`| `{ createdAt: 1 }` | TTL Index (7 days) | Automatic cleanup of aged dead-letter payloads. |

### 4.4 Data Lifecycle Management, TTL Indexes & Cold Storage Archival
High-volume enterprise tenants generate tens of millions of chat messages and media files annually. Storing multi-year historical logs in active MongoDB RAM leads to ballooning infrastructure costs.

#### Data Tiering Strategy:
1. **Hot Tier (MongoDB Primary Cluster - Last 90 Days):**
   All active conversations, open tickets, customer records, and recent messages remain in MongoDB Atlas with index coverage.
2. **Warm Tier (MongoDB Atlas Online Archive - 90 Days to 1 Year):**
   Automated Atlas Online Archive policies migrate messages older than 90 days to compressed S3 object storage while remaining queryable via Mongoose using MongoDB Federated Queries.
3. **Cold Tier (Cloudflare R2 Media Vault - Permanent):**
   All inbound and outbound media (voice notes, images, PDFs) are stored in Cloudflare R2 with deterministic keys (`media/{tenantId}/{year}/{month}/{mediaId}.webm`). Because R2 charges **$0 egress fees**, enterprise tenants can access media indefinitely without bandwidth surcharges.

### 4.5 Distributed Concurrency Control: Redis Atomic Counters & Redlock

#### Eliminating Write Contention on `Tenant.save()`:
In the legacy codebase, every single outbound message triggered `circuitBreaker.ts:trackTierCapacity`, which performed `Tenant.findById(...)` followed by `await tenant.save()`. This caused document lock contention and frequent `VersionError` failures.

* **Enterprise Solution:** Replace document writes with atomic Redis commands:
  ```typescript
  // Atomic increment with 24-hour expiration
  const currentCount = await redisClient.incr(`rate:tier:${phoneNumberId}:24h`);
  if (currentCount === 1) {
    await redisClient.expire(`rate:tier:${phoneNumberId}:24h`, 86400);
  }
  ```
  Execution latency drops from 45ms to 0.4ms with zero MongoDB IOPS.

#### Distributed Slot Mutex (Redlock):
In `slotReservationEngine.ts:59-98`, appointment slot reservation executed `findOne` followed by `create`, creating a race condition where two simultaneous requests could book the same clinician slot.

* **Enterprise Solution:** Acquire a distributed Redis lock before checking availability:
  ```typescript
  // kernel-os/src/connectors/calendar/slotReservationEngine.ts
  import Redlock from 'redlock';
  import { redisClient } from '../resilience/redisClient';

  const redlock = new Redlock([redisClient], { retryCount: 3, retryDelay: 200 });

  export async function holdSlotAtomically(
    tenantId: string, 
    resourceId: string, 
    startTime: Date, 
    endTime: Date, 
    customerId: string
  ): Promise<ISlotReservation> {
    const lockKey = `lock:slot:${tenantId}:${resourceId}:${startTime.getTime()}`;
    const lock = await redlock.acquire([lockKey], 5000); // 5-second lease
    
    try {
      // Check existing reservation
      const conflict = await SlotReservation.findOne({
        tenantId,
        resourceId,
        status: { $in: ['temporary_hold', 'confirmed'] },
        $or: [
          { startTime: { $lt: endTime, $gte: startTime } },
          { endTime: { $gt: startTime, $lte: endTime } }
        ]
      });

      if (conflict) {
        throw new Error('SLOT_ALREADY_RESERVED');
      }

      return await SlotReservation.create({
        tenantId,
        resourceId,
        customerId,
        startTime,
        endTime,
        status: 'temporary_hold',
        holdExpiresAt: new Date(Date.now() + 15 * 60 * 1000) // 15-minute hold
      });
    } finally {
      await lock.release();
    }
  }
  ```

### 4.6 Database Failover, Read Preference Routing & High Availability
* **Replica Set Topologies:** Production MongoDB Atlas runs a 3-node replica set (Primary-Secondary-Secondary) distributed across distinct availability zones.
* **Secondary Preferred Routing:** Queries that power analytical reports, audience segmentation, broadcast recipient resolution, and historical chat search are flagged with `.read('secondaryPreferred')`. This frees primary node compute to focus exclusively on write transactions and webhook ingestion.
* **Automated Failover:** If the primary node experiences hardware failure, MongoDB Atlas promotes an in-sync secondary in under 5 seconds. Mongoose driver retries (`retryWrites: true`) buffer in-flight mutations, preventing user-facing HTTP 500 errors.

---

## 5. Enterprise UI/UX Architecture & Modern Design System

### 5.1 Next.js 16 App Router Transition: URL-Driven Nested Layouts
Our frontend investigation revealed that `web/src/app/page.tsx` renders all 9 application modules inside a single monolithic component controlled by `const [activeTab, setActiveTab] = useState('chats')`. This creates critical limitations:
* **Context Loss:** Switching tabs unmounts `ChatsView`, wiping out scroll position, unsaved chat drafts, search queries, and filter states.
* **No Deep-Linking:** The browser URL remains permanently at `/`. An agent cannot share a direct URL to a customer chat (`/chats/cust_123`) or broadcast report.
* **Broken Navigation:** Browser Back and Forward buttons do not function.

#### Target App Router Directory Hierarchy:
```
web/src/app/
├── (auth)/
│   ├── login/page.tsx
│   └── verify/page.tsx
│
├── (workspace)/
│   └── [tenantSlug]/
│       ├── layout.tsx              # Persistent Shell (Sidebar, Header, PipoMic, PusherProvider)
│       │
│       ├── chats/
│       │   ├── layout.tsx          # 2-Column Split: Conversation List + Chat Pane
│       │   ├── page.tsx            # Empty State ("Select a conversation to start")
│       │   └── [customerId]/
│       │       └── page.tsx        # Active Chat Stream + Customer EHR/CRM Drawer
│       │
│       ├── calendar/
│       │   ├── page.tsx            # Clinician Slot Booking & Chair View
│       │   └── [resourceId]/page.tsx
│       │
│       ├── broadcast/
│       │   ├── page.tsx            # Campaign Manager & Live Delivery Metrics
│       │   ├── new/page.tsx        # 4-Step Broadcast Launch Wizard
│       │   └── [campaignId]/page.tsx # Real-time campaign delivery telemetry
│       │
│       ├── segments/
│       │   └── page.tsx            # Dynamic multi-criteria audience query builder
│       │
│       ├── templates/
│       │   ├── page.tsx            # Meta HSM Template Gallery & Statuses
│       │   └── editor/page.tsx     # Phone Simulator & Dynamic Variable Editor
│       │
│       ├── automation/
│       │   └── page.tsx            # Visual Node Workflow & Bot Studio
│       │
│       ├── connectors/
│       │   └── page.tsx            # Meta WABA, Razorpay, CAPI, Webhook Tokens
│       │
│       └── settings/
│           ├── branches/page.tsx   # Multi-Location Channel Manager
│           ├── team/page.tsx       # RBAC Staff Permissions & Invites
│           └── wallet/page.tsx     # Balance Recharge & Ledger Statement
```

### 5.2 Enterprise State Management: Server State vs. Ephemeral UI State
Enterprise web applications fail when server data is forced into client-side UI stores. Tharo Core enforces a clean boundary:

```
┌────────────────────────────────────────────────────────────────────────────────────────┐
│                          FRONTEND STATE ARCHITECTURE                                   │
├────────────────────────────────────────────────────────────────────────────────────────┤
│                                                                                        │
│   SERVER REPLICATED STATE (TanStack Query v5)                                          │
│   • Asynchronous server entities: Customers, Messages, Templates, Campaigns            │
│   • Automatic cache invalidation, deduplication, and stale-while-revalidate             │
│   • Optimistic UI Updates: Immediate bubble render with pending clock icon             │
│   • Cache Keys:                                                                        │
│     - ['customers', tenantSlug, { queue, search, tag }]                                │
│     - ['messages', tenantSlug, customerId]                                             │
│     - ['campaigns', tenantSlug]                                                        │
│     - ['wallet', tenantSlug]                                                           │
│                                                                                        │
│   CLIENT EPHEMERAL STATE (Zustand Stores)                                              │
│   • useUIStore: Sidebar expanded/collapsed, Command palette open, Active modal ID       │
│   • usePipoStore: isRecording, audioLevel, isProcessing, undoToastStack                │
│   • usePresenceStore: Active agents viewing customerId, live typing indicators         │
│                                                                                        │
└────────────────────────────────────────────────────────────────────────────────────────┘
```

#### TanStack Query Optimistic Message Dispatch:
When an agent sends a message, TanStack Query immediately appends the message bubble to the thread before the HTTP response returns. If the API succeeds, the temporary ID is swapped with the permanent database ID; if the network fails, the UI renders a red retry icon and restores the draft.

### 5.3 Real-Time Bi-Directional Event Synchronization (Pusher / WebSocket)
While `kernel-os` emits Pusher events (`message:new`, `message:status_updated`, `customer:sla_breached`), the existing frontend lacked a client listener.

#### Global Real-Time Event Provider:
A persistent context provider subscribes to the authenticated tenant channel `private-tenant-${tenantId}`:

```tsx
// web/src/components/providers/RealtimeProvider.tsx
'use client';

import React, { useEffect } from 'react';
import Pusher from 'pusher-js';
import { useQueryClient } from '@tanstack/react-query';
import { usePresenceStore } from '@/stores/usePresenceStore';

export function RealtimeProvider({ 
  tenantId, 
  children 
}: { 
  tenantId: string; 
  children: React.ReactNode 
}) {
  const queryClient = useQueryClient();
  const setAgentPresence = usePresenceStore(s => s.setAgentPresence);

  useEffect(() => {
    const pusher = new Pusher(process.env.NEXT_PUBLIC_PUSHER_KEY!, {
      cluster: process.env.NEXT_PUBLIC_PUSHER_CLUSTER!,
      authEndpoint: '/api/pusher/auth',
      auth: { headers: { 'x-tenant-id': tenantId } }
    });

    const channel = pusher.subscribe(`private-tenant-${tenantId}`);

    // 1. Live Inbound / Outbound Message
    channel.bind('message:new', (data: { customerId: string; message: any }) => {
      queryClient.setQueryData(['messages', tenantId, data.customerId], (old: any[] = []) => [
        ...old,
        data.message
      ]);
      queryClient.invalidateQueries({ queryKey: ['customers', tenantId] });
    });

    // 2. Status Updates (Sent -> Delivered -> Read Checkmarks)
    channel.bind('message:status_updated', (data: { messageId: string; status: string }) => {
      queryClient.setQueriesData({ queryKey: ['messages', tenantId] }, (old: any) => {
        if (!Array.isArray(old)) return old;
        return old.map(m => m._id === data.messageId ? { ...m, status: data.status } : m);
      });
    });

    // 3. Agent Collision Presence
    channel.bind('agent:presence', (data: { customerId: string; agentName: string; isTyping: boolean }) => {
      setAgentPresence(data.customerId, data.agentName, data.isTyping);
    });

    return () => {
      channel.unbind_all();
      pusher.unsubscribe(`private-tenant-${tenantId}`);
    };
  }, [tenantId, queryClient, setAgentPresence]);

  return <>{children}</>;
}
```

### 5.4 High-Performance DOM Virtualization (@tanstack/react-virtual)
In high-volume accounts (5,000+ active contacts or 1,200+ messages in a patient history), rendering standard DOM lists causes severe browser memory bloat and frame drop (<15 FPS).

#### Virtualized Components Architecture:
1. **Virtualized Conversation Queue (`ConversationListVirtualizer`):**
   * Uses `@tanstack/react-virtual` with fixed row heights (`estimateSize: () => 76`).
   * Only the ~12 visible conversation cards are mounted in the DOM. Memory usage remains constant whether displaying 50 or 50,000 contacts.
2. **Dynamic Reverse-Virtualized Message Stream (`MessageStreamVirtualizer`):**
   * Message bubbles vary in height depending on text length, image attachments, or interactive template buttons.
   * Employs dynamic measurement (`estimateSize: () => 64`) with reverse scrolling (`count: messages.length`, auto-scroll pinned to bottom for incoming messages).

### 5.5 Enterprise Design System & Headless Accessibility Primitives
The UI moves away from ad-hoc classes toward a structured, accessible design system:

* **Headless Accessible Primitives (`@radix-ui/react-*`):**
  * Dialog / Modals: `@radix-ui/react-dialog` (Focus trapping, Escape to close, ARIA role attributes)
  * Dropdowns & Context Menus: `@radix-ui/react-dropdown-menu`
  * Popovers & Tooltips: `@radix-ui/react-popover`, `@radix-ui/react-tooltip`
  * Accessible Form Controls: `@radix-ui/react-select`, `@radix-ui/react-tabs`
* **Tailwind v4 Semantic Design Tokens (`globals.css`):**
  ```css
  @theme {
    --color-surface-base: var(--bg-surface-base);
    --color-surface-raised: var(--bg-surface-raised);
    --color-surface-overlay: var(--bg-surface-overlay);
    
    --color-brand-primary: #008069;
    --color-brand-secondary: #00a884;
    
    --color-status-sla-breach: #ef4444;
    --color-status-window-open: #10b981;
    --color-status-window-expired: #64748b;
    
    --color-wa-bubble-incoming: #ffffff;
    --color-wa-bubble-outgoing: #d9fdd3;
  }
  ```
* **Strict Schema Form Validation:** Forms (broadcast launchers, template creators, appointment bookings) are standardized on `react-hook-form` paired with `zod` for client-side type-safe validation before API dispatch.

### 5.6 Responsive Layout Hierarchy & Mobile Optimization (100dvh)
Enterprise operators access Tharo Core across mobile phones (receptionists on WhatsApp Web mobile), iPads / Android tablets (doctors in treatment rooms), and ultra-wide desktop monitors (call center operators).

```
┌────────────────────────────────────────────────────────────────────────────────────────┐
│                              RESPONSIVE BREAKPOINT SYSTEM                              │
├────────────────────────────────────────────────────────────────────────────────────────┤
│                                                                                        │
│  Mobile (< 768px):                                                                     │
│  • Single-pane view: Toggle between Queue List and Active Chat thread                  │
│  • Full viewport height using CSS 100dvh to eliminate iOS Safari address bar jumps   │
│  • interactive-widget=resizes-content viewport flag prevents soft keyboard overlap     │
│                                                                                        │
│  Tablet (768px - 1280px):                                                              │
│  • 2-Column Split: Narrow icon navigation rail + Conversation List (320px) + Chat Pane │
│  • Drawer for Customer EHR slides in as an overlay modal                               │
│                                                                                        │
│  Desktop & Ultra-Wide (> 1280px):                                                      │
│  • 4-Column Studio Layout:                                                             │
│    [Sidebar Rail: 64px] | [Queue: 360px] | [Active Chat: 1fr] | [EHR Drawer: 380px]    │
│                                                                                        │
└────────────────────────────────────────────────────────────────────────────────────────┘
```

### 5.7 Collaborative Real-Time UX: Agent Collision Shield & Status Capsules
In multi-agent workspaces, two agents opening the same patient conversation often reply simultaneously with conflicting instructions.

#### Live Agent Collision Shield:
When Agent Priya opens Customer Rohit’s conversation, the frontend emits an ephemeral presence event. If Agent Sneha subsequently opens the same conversation:
1. An ambient alert banner appears at the top of the chat:  
   `"⚠️ Dr. Sneha is currently viewing this conversation"`
2. If Agent Sneha begins typing in the message composer, the composer displays:  
   `"Dr. Sneha is typing a message..."` with a lock icon, preventing accidental double-replies.

### 5.8 Pipo AI Silent Voice Copilot UI Integration
Pipo AI is integrated as a permanent, non-intrusive floating copilot across all workspace views:

```
┌────────────────────────────────────────────────────────────────────────────────────────┐
│                          PIPO AI UI INTERACTION PATTERN                                │
├────────────────────────────────────────────────────────────────────────────────────────┤
│                                                                                        │
│  1. Activation:                                                                        │
│     • Floating Mic Button pinned to bottom-right (or keyboard shortcut Alt + V)        │
│     • Ambient turquoise glow pulses smoothly around the button                         │
│                                                                                        │
│  2. Silent Capture (2-15 seconds):                                                     │
│     • Staff speaks: "Book teeth whitening for Amit tomorrow at 3 PM with Dr. Sneha"   │
│     • No spoken voice feedback or audio response is ever played back                   │
│                                                                                        │
│  3. Sub-Second Mutation & Field Highlighting:                                          │
│     • Backend parses intent via Groq Whisper + GPT-4o-mini in < 600ms                  │
│     • Appointment slot is reserved immediately                                         │
│     • Calendar grid or contact list flashes with soft emerald highlight                │
│                                                                                        │
│  4. 5-Second Undo Toast:                                                               │
│     ┌──────────────────────────────────────────────────────────────────────────────┐   │
│     │ ✓ Booked Whitening for Amit with Dr. Sneha tomorrow at 3:00 PM  [ UNDO (4s) ]│   │
│     └──────────────────────────────────────────────────────────────────────────────┘   │
│     • Clicking [UNDO] cancels the reservation and reverts state via POST /api/pipo/undo│
│                                                                                        │
└────────────────────────────────────────────────────────────────────────────────────────┘
```

---

## 6. Phased Execution Roadmap & Enterprise Implementation Plan

The transformation of Tharo Core into an enterprise-grade platform is divided into three sequenced phases. Each phase is self-contained, adheres to strict prerequisites, and defines measurable acceptance criteria.

```
┌────────────────────────────────────────────────────────────────────────────────────────┐
│                             PHASED EXECUTION TIMELINE                                  │
├────────────────────────────────────────────────────────────────────────────────────────┤
│                                                                                        │
│   PHASE 1: Foundational Decoupling, Queue Modernization & Zero-Trust Isolation         │
│   Duration: Weeks 1–4                                                                  │
│   Focus: BullMQ queue topology, webhook decoupling, security remediation, compound indexes│
│                                                                                        │
│   PHASE 2: Enterprise Scale, Real-Time Event Sync & App Router UI Modernization        │
│   Duration: Weeks 5–8                                                                  │
│   Focus: Next.js App Router, TanStack Query + Zustand, Pusher sync, DOM virtualization│
│                                                                                        │
│   PHASE 3: Enterprise Hardening, Advanced Multi-Region Resilience & Scale              │
│   Duration: Weeks 9–12                                                                 │
│   Focus: MongoDB sharded cluster, Redlock mutexes, multi-number hub, automated DR drills│
│                                                                                        │
└────────────────────────────────────────────────────────────────────────────────────────┘
```

---

### 6.1 Phase 1: Foundational Decoupling, Queue Modernization & Zero-Trust Isolation

#### 1. Objectives & Architectural Scope
* Decouple webhook ingress from processing workloads by introducing BullMQ over Redis.
* Remediate the tenant isolation bypass in `customerRouter.ts` using strict zero-trust middleware.
* Replace the synchronous 1-minute MongoDB polling cron dispatcher with distributed BullMQ background workers.
* Implement database connection pooling and establish the foundational compound indexing matrix.

#### 2. Prerequisites
* Upgraded Redis cluster instance (Redis 7+ or Valkey) provisioned and reachable with persistence enabled (`appendonly yes`).
* MongoDB Atlas M30+ replica set accessible with database user possessing `createIndex` privileges.

#### 3. Key Deliverables & Implementation Modules
1. **BullMQ Producer & Worker Subsystem (`kernel-os/src/core/queue/`):**
   * Install `bullmq` and configure connection pooling to `redisClient.ts`.
   * Create queues: `webhook-inbound`, `message-dispatch-high-priority`, `message-dispatch-bulk`, `voice-transcription`, and `dead-letter-queue`.
   * Refactor `webhookRouter.ts` to push incoming payloads into `webhook-inbound` and immediately return HTTP 200 `EVENT_RECEIVED` (<15ms).
2. **Zero-Trust Tenant Scoping Guard:**
   * Implement `enforceTenantScope.ts` middleware and mount across `customerRouter.ts`, `campaignRouter.ts`, `templateRouter.ts`, and `connectorRouter.ts`.
   * Enforce that non-superadmin tokens cannot access or query data outside their authenticated `req.user.tenantId`.
3. **Database Connection & Indexing Matrix:**
   * Update `server.ts` Mongoose connection options with `maxPoolSize: 50`, `minPoolSize: 10`, `w: majority`, and `readPreference: secondaryPreferred`.
   * Apply compound indexes on `Customer`, `Message`, `ScheduledMessage`, and `SlotReservation`.
4. **Distributed Redis Leaky Bucket Pacer:**
   * Deploy the Redis Lua token bucket script to pace outbound WhatsApp messages according to channel tier limits (5 to 500 msg/sec).

#### 4. Phase 1 Acceptance Criteria & Verification Status
- [x] **Zero-Trust Parameter Scoping (`enforceTenantScope.ts`):** Automated security penetration tests (`kernel-os/test-security-suite.ts`) confirm that requesting `GET /api/customers?tenantId=OTHER_ID` with an agent token returns `HTTP 403 TENANT_ACCESS_DENIED` across query, body, and transport headers.
- [x] **Queue-Scoped RBAC Isolation:** Agent queries strictly constrained to `assignedQueues`, preventing unauthorized cross-department lead access (`kernel-os/test-queue-scoping.ts`).
- [x] **Role-Gated Actions:** Contact CSV exports and WhatsApp template mutations strictly restricted to `TENANT_ADMIN` and `SUPER_ADMIN`.
- [x] **Distributed Redis Leaky Bucket Rate Limiter:** Atomic Lua script (`LEAKY_BUCKET_LUA`) and sliding-window counters implemented in `redisClient.ts` and `rateLimiter.ts` with in-memory resilient fallback.
- [x] **MongoDB ACID Sessions & Conditional Wallet Debits:** Multi-document ACID transaction sessions (`withMongoTransaction`) coupled with atomic conditional balance decrements (`$inc` + `{ 'wallet.balance': { $gte: amount } }`) in `walletService.ts` to eliminate double-spending race conditions.
- [x] **Database Connection Pool Optimization:** Mongoose connection pool configured in `server.ts` (`maxPoolSize: 50`, `minPoolSize: 10`, `socketTimeoutMS: 45000`, `readPreference: 'secondaryPreferred'`).
- [x] **Vertical Domain Operations Hub & Header Extension Dropdown:** Elevated `FloatingNavRail.tsx` into an authentic business operations hub (Appointments, Clinical EHR, 6-Month Recalls, 1-click vertical presets) while relocating developer diagnostics to the Header's "More" (`···`) popover menu.
- [ ] Express webhook endpoint acknowledges Meta Cloud API in `< 15ms` (P99) under simulated 1,000 req/sec load test.
- [ ] BullMQ background workers process 10,000 scheduled messages without dropping or blocking high-priority transactional OTPs.
- [ ] Dead-letter payloads route to `WebhookDeadLetter` collection with stack trace and can be successfully reprocessed via `POST /api/admin/dlq/replay`.

#### 5. Operational Risk & Mitigation
* **Risk:** Redis cluster network partition halts job dispatch.
* **Mitigation:** Implement BullMQ in-memory failover fallback and configure Redis Sentinel automated failover with 3-second heartbeat timeouts.

---

### 6.2 Phase 2: Enterprise Scale, Real-Time Event Sync & App Router UI

#### 1. Objectives & Architectural Scope
* Refactor the frontend from the monolithic SPA (`page.tsx`) to Next.js 16 App Router nested directory layouts with deep-linking support.
* Integrate TanStack Query v5 and Zustand for clean server/client state management.
* Connect client-side Pusher real-time event subscriptions for live chat streaming and delivery status checkmarks.
* Implement `@tanstack/react-virtual` virtualization for high-density customer queues and message streams.
* Implement the Pipo AI silent voice-to-action copilot (backend router + frontend floating mic).

#### 2. Prerequisites
* Completion and verification of Phase 1 queue decoupling and zero-trust middleware.
* Pusher Channels account configured with private channel authorization endpoint (`/api/pusher/auth`).
* Groq Cloud API credentials (`GROQ_API_KEY`) and OpenAI API credentials (`OPENAI_API_KEY`) provisioned.

#### 3. Key Deliverables & Implementation Modules
1. **Next.js 16 App Router Layout Re-architecture (`web/src/app/(workspace)/[tenantSlug]/`):**
   * Restructure routes into nested layouts: `chats/[customerId]`, `broadcast`, `calendar`, `templates`, `automation`, `connectors`.
   * Enable browser deep-linking and back/forward navigation across all views.
2. **Server-State Management with TanStack Query v5:**
   * Implement query hooks with optimistic updates for message dispatch and contact tagging.
   * Configure stale-while-revalidate policies (30s stale time for queues; infinite for archived messages).
3. **Pusher Real-Time Event Bus Integration:**
   * Create `RealtimeProvider.tsx` subscribing to `private-tenant-${tenantId}`.
   * Bind event handlers: `message:new`, `message:status_updated`, `agent:presence`, `broadcast:progress`.
4. **DOM Virtualization:**
   * Replace `.map()` arrays in `ChatsView.tsx` with `@tanstack/react-virtual` virtualized windowing.
5. **Pipo AI Silent Voice Copilot Engine:**
   * Backend: Create `kernel-os/src/core/pipo/` (`pipoRouter.ts`, `pipoTranscriber.ts`, `pipoParser.ts`, `pipoExecutor.ts`).
   * Frontend: Build `PipoFloatingMic.tsx`, `PipoActionToast.tsx`, and `usePipoVoiceRecorder.ts`.
   * Enforce strict invariants: Zero audio out, <600ms latency, and 5-second undo toast.

#### 4. Phase 2 Acceptance Criteria
- [ ] Navigating between `/chats/cust_123` and `/broadcast` preserves scroll offsets, filter selections, and active draft states.
- [ ] Incoming WhatsApp messages appear in the active chat pane within `< 100ms` of webhook arrival without requiring manual page refresh.
- [ ] Scrolling a customer list containing 10,000 contacts maintains a steady 60 FPS without memory leaks or DOM freezing.
- [ ] Pipo voice command ("Hold consultation for Rahul tomorrow at 5 PM") completes transcription and database slot hold with visual confirmation in `< 600ms`.
- [ ] Clicking `[Undo]` on the Pipo visual toast within 5 seconds completely rolls back the created slot reservation.

#### 5. Operational Risk & Mitigation
* **Risk:** High volume of real-time Pusher messages saturates client browsers.
* **Mitigation:** Debounce rapid status updates (e.g., delivered -> read) and batch UI re-renders using React 19 concurrent features (`startTransition`).

---

### 6.3 Phase 3: Enterprise Hardening, Advanced Multi-Region Resilience & Scale

#### 1. Objectives & Architectural Scope
* Enable MongoDB Atlas sharding across operational collections using compound hashed shard keys (`{ tenantId: "hashed", _id: 1 }`).
* Implement Redlock distributed mutex locks for atomic slot holds and inventory reservations.
* Scale multi-number WhatsApp hub to support 50+ phone numbers per enterprise account with regional routing.
* Establish automated disaster recovery (DR), continuous backup verification, and multi-region failover pipelines.

#### 2. Prerequisites
* Completion of Phase 1 and Phase 2.
* MongoDB Atlas sharded cluster provisioned (2+ shard nodes per zone).
* Cross-region Cloudflare R2 bucket replication enabled.

#### 3. Key Deliverables & Implementation Modules
1. **MongoDB Atlas Shard Key Deployment:**
   * Execute zero-downtime shard key migration on `messages`, `customers`, `scheduledmessages`, and `wallettransactions`.
   * Validate that all tenant-scoped queries hit dedicated shard targets without scatter-gather operations.
2. **Distributed Slot Hold Mutex (Redlock):**
   * Wrap `holdSlot` in `slotReservationEngine.ts` with distributed Redlock primitives to make concurrent double-booking mathematically impossible.
3. **Multi-Number WhatsApp Hub & Regional Branch Routing:**
   * Implement automated routing of inbound customer queries to specific clinic branch channels based on customer pin code or historical assignment.
4. **Disaster Recovery & Automated Failover Drills:**
   * Configure multi-region read replicas with automated traffic failover via Cloudflare Load Balancing.
   * Conduct simulated chaos engineering tests: primary Redis node termination, MongoDB primary step-down, and Meta Cloud API outage simulation.

#### 4. Phase 3 Acceptance Criteria
- [ ] MongoDB Atlas shard distribution analysis confirms even chunk distribution across all shards with zero scatter-gather overhead for tenant queries.
- [ ] Concurrent stress test simulating 100 simultaneous requests for the exact same doctor slot results in exactly 1 hold and 99 `SLOT_ALREADY_RESERVED` rejections.
- [ ] Simulated abrupt failure of primary Redis node results in automatic sentinel failover to replica in `< 3 seconds` with zero lost queue jobs.
- [ ] Meta API circuit breaker successfully trips during simulated HTTP 429 flood, pauses outbound queue, and resumes via half-open probe after cooldown.

#### 5. Operational Risk & Mitigation
* **Risk:** Shard key re-balancing operations introduce temporary query latency spikes.
* **Mitigation:** Schedule shard balancing windows during off-peak hours (02:00–05:00 IST) and restrict balancer chunk migration bandwidth.

---

### 6.4 Zero-Downtime Data Migration & Cutover Strategy

To transition an active production system to this enterprise architecture without customer downtime, the engineering team adheres to a strict five-stage migration protocol:

```
┌────────────────────────────────────────────────────────────────────────────────────────┐
│                        ZERO-DOWNTIME MIGRATION PROTOCOL                                │
├────────────────────────────────────────────────────────────────────────────────────────┤
│                                                                                        │
│  Stage 1: Pre-Deployment Indexing (Online Background Builds)                           │
│  • Create all new compound indexes with { background: true } on active collections    │
│  • Verify 100% index build completion before deploying code changes                   │
│                                                                                        │
│  Stage 2: Dual-Run Shadow Ingress                                                      │
│  • Webhook ingress pushes payload to both BullMQ queue and legacy processing pipeline  │
│  • Compare execution results in shadow mode to verify data fidelity and zero drops     │
│                                                                                        │
│  Stage 3: BullMQ Worker Cutover & Polling Cron Deprecation                             │
│  • Activate BullMQ background workers as primary message dispatch engine               │
│  • Decommission 1-minute HTTP cron polling loop (/api/cron/dispatch)                   │
│                                                                                        │
│  Stage 4: Frontend Canary Deployment                                                   │
│  • Roll out Next.js App Router workspace under feature flag (tenant-by-tenant)         │
│  • Monitor browser error budgets, Core Web Vitals, and WebSocket connection stability  │
│                                                                                        │
│  Stage 5: Final Shard Key Activation & Legacy Cleanup                                  │
│  • Execute sh.shardCollection on Atlas cluster                                         │
│  • Deprecate legacy monolithic SPA routes and remove unused dependencies               │
│                                                                                        │
└────────────────────────────────────────────────────────────────────────────────────────┘
```

---

### 6.5 Operational Monitoring, Observability & Disaster Recovery Validation

#### Distributed Observability Stack:
* **Metrics & Dashboards (Prometheus & Grafana):**
  * BullMQ Queue Metrics: Active jobs, waiting jobs, delayed jobs, failed jobs, DLQ backlog.
  * Meta Channel Health: Real-time leaky bucket fill levels, circuit breaker state, 24-hour unique contact counter.
  * Ingress Latencies: Express P95/P99 response times, Redis get/set latency, MongoDB execution stats.
* **Structured JSON Logging (Pino):**
  * Every log line includes `{ tenantId, traceId, customerId, action }` for centralized indexing in Datadog or OpenTelemetry.
* **Disaster Recovery RTO & RPO Targets:**
  * **Recovery Time Objective (RTO):** `< 5 minutes` (Automated container redeployment + database replica promotion).
  * **Recovery Point Objective (RPO):** `< 0 seconds` for committed transactions (guaranteed by MongoDB `w: majority` and Redis AOF persistence).

---

## Conclusion & Architecture Sign-Off

This document constitutes the canonical technical roadmap and architectural specification for scaling Tharo Core to enterprise tier. By modernizing queue topologies with BullMQ, establishing zero-trust tenant isolation, bounding database connection pools, sharding high-growth collections, and delivering a virtualized, real-time App Router interface, Tharo Core establishes the structural foundation to sustain hundreds of millions of monthly interactions with uncompromising speed, stability, and security.
