-- Synthetic pre-upgrade database (init migration only) used by tests/migration.test.mjs.
-- Generated with fake people (example.test emails, password "Password@123", bcrypt cost 4).
-- 4 offices (two share a city, one has none), an owner, extra admins, employees, inventory,
-- assets, an open assignment, approved/pending/rejected bookings and a car trip.
--
-- PostgreSQL database dump
--


-- Dumped from database version 16.15 (Ubuntu 16.15-0ubuntu0.24.04.1)
-- Dumped by pg_dump version 16.15 (Ubuntu 16.15-0ubuntu0.24.04.1)

SET statement_timeout = 0;
SET lock_timeout = 0;
SET idle_in_transaction_session_timeout = 0;
SET client_encoding = 'UTF8';
SET standard_conforming_strings = on;
SELECT pg_catalog.set_config('search_path', '', false);
SET check_function_bodies = false;
SET xmloption = content;
SET client_min_messages = warning;
SET row_security = off;

--
-- Name: AssetCondition; Type: TYPE; Schema: public; Owner: -
--

CREATE TYPE public."AssetCondition" AS ENUM (
    'GOOD',
    'DAMAGED',
    'UNDER_MAINTENANCE'
);


--
-- Name: AssetEventType; Type: TYPE; Schema: public; Owner: -
--

CREATE TYPE public."AssetEventType" AS ENUM (
    'CREATED',
    'UPDATED',
    'ASSIGNED',
    'RETURNED',
    'CONDITION_CHANGED',
    'STATUS_CHANGED',
    'ARCHIVED',
    'RESTORED'
);


--
-- Name: AssetGroup; Type: TYPE; Schema: public; Owner: -
--

CREATE TYPE public."AssetGroup" AS ENUM (
    'GENERAL',
    'IT'
);


--
-- Name: AssetStatus; Type: TYPE; Schema: public; Owner: -
--

CREATE TYPE public."AssetStatus" AS ENUM (
    'AVAILABLE',
    'ASSIGNED',
    'UNDER_MAINTENANCE',
    'RETIRED'
);


--
-- Name: BookingStatus; Type: TYPE; Schema: public; Owner: -
--

CREATE TYPE public."BookingStatus" AS ENUM (
    'PENDING',
    'APPROVED',
    'REJECTED',
    'CANCELLED'
);


--
-- Name: BookingType; Type: TYPE; Schema: public; Owner: -
--

CREATE TYPE public."BookingType" AS ENUM (
    'MEETING',
    'BLOCKED'
);


--
-- Name: CarRequestStatus; Type: TYPE; Schema: public; Owner: -
--

CREATE TYPE public."CarRequestStatus" AS ENUM (
    'PENDING',
    'ASSIGNED',
    'COMPLETED',
    'REJECTED',
    'CANCELLED'
);


--
-- Name: CarStatus; Type: TYPE; Schema: public; Owner: -
--

CREATE TYPE public."CarStatus" AS ENUM (
    'ACTIVE',
    'UNDER_MAINTENANCE',
    'RETIRED'
);


--
-- Name: InventoryTransactionType; Type: TYPE; Schema: public; Owner: -
--

CREATE TYPE public."InventoryTransactionType" AS ENUM (
    'STOCK_IN',
    'STOCK_OUT',
    'USAGE'
);


--
-- Name: NotificationType; Type: TYPE; Schema: public; Owner: -
--

CREATE TYPE public."NotificationType" AS ENUM (
    'SUCCESS',
    'INFO',
    'WARNING',
    'ERROR'
);


--
-- Name: Role; Type: TYPE; Schema: public; Owner: -
--

CREATE TYPE public."Role" AS ENUM (
    'ADMIN',
    'EMPLOYEE'
);


SET default_tablespace = '';

SET default_table_access_method = heap;

--
-- Name: ActivityLog; Type: TABLE; Schema: public; Owner: -
--

CREATE TABLE public."ActivityLog" (
    id integer NOT NULL,
    "officeId" integer,
    "userId" integer,
    action character varying(50) NOT NULL,
    "entityType" character varying(50) NOT NULL,
    "entityId" integer,
    description character varying(500) NOT NULL,
    "createdAt" timestamp(3) without time zone DEFAULT CURRENT_TIMESTAMP NOT NULL
);


--
-- Name: ActivityLog_id_seq; Type: SEQUENCE; Schema: public; Owner: -
--

CREATE SEQUENCE public."ActivityLog_id_seq"
    AS integer
    START WITH 1
    INCREMENT BY 1
    NO MINVALUE
    NO MAXVALUE
    CACHE 1;


--
-- Name: ActivityLog_id_seq; Type: SEQUENCE OWNED BY; Schema: public; Owner: -
--

ALTER SEQUENCE public."ActivityLog_id_seq" OWNED BY public."ActivityLog".id;


--
-- Name: Asset; Type: TABLE; Schema: public; Owner: -
--

CREATE TABLE public."Asset" (
    id integer NOT NULL,
    "officeId" integer NOT NULL,
    name character varying(150) NOT NULL,
    "categoryId" integer NOT NULL,
    "assetTag" character varying(50) NOT NULL,
    "brandModel" character varying(150),
    "serialNumber" character varying(100),
    "purchaseDate" date,
    location character varying(150),
    condition public."AssetCondition" DEFAULT 'GOOD'::public."AssetCondition" NOT NULL,
    status public."AssetStatus" DEFAULT 'AVAILABLE'::public."AssetStatus" NOT NULL,
    remarks text,
    "isActive" boolean DEFAULT true NOT NULL,
    "createdAt" timestamp(3) without time zone DEFAULT CURRENT_TIMESTAMP NOT NULL,
    "updatedAt" timestamp(3) without time zone NOT NULL
);


--
-- Name: AssetAssignment; Type: TABLE; Schema: public; Owner: -
--

CREATE TABLE public."AssetAssignment" (
    id integer NOT NULL,
    "assetId" integer NOT NULL,
    "userId" integer NOT NULL,
    "assignedById" integer NOT NULL,
    "assignedAt" date NOT NULL,
    "expectedReturnDate" date,
    "returnedAt" date,
    "conditionAtAssignment" public."AssetCondition" NOT NULL,
    "conditionAtReturn" public."AssetCondition",
    notes character varying(500),
    "returnNotes" character varying(500),
    "createdAt" timestamp(3) without time zone DEFAULT CURRENT_TIMESTAMP NOT NULL,
    "updatedAt" timestamp(3) without time zone NOT NULL
);


--
-- Name: AssetAssignment_id_seq; Type: SEQUENCE; Schema: public; Owner: -
--

CREATE SEQUENCE public."AssetAssignment_id_seq"
    AS integer
    START WITH 1
    INCREMENT BY 1
    NO MINVALUE
    NO MAXVALUE
    CACHE 1;


--
-- Name: AssetAssignment_id_seq; Type: SEQUENCE OWNED BY; Schema: public; Owner: -
--

ALTER SEQUENCE public."AssetAssignment_id_seq" OWNED BY public."AssetAssignment".id;


--
-- Name: AssetCategory; Type: TABLE; Schema: public; Owner: -
--

CREATE TABLE public."AssetCategory" (
    id integer NOT NULL,
    name character varying(100) NOT NULL,
    "group" public."AssetGroup" NOT NULL,
    assignable boolean DEFAULT true NOT NULL,
    "sortOrder" integer DEFAULT 0 NOT NULL,
    "createdAt" timestamp(3) without time zone DEFAULT CURRENT_TIMESTAMP NOT NULL
);


--
-- Name: AssetCategory_id_seq; Type: SEQUENCE; Schema: public; Owner: -
--

CREATE SEQUENCE public."AssetCategory_id_seq"
    AS integer
    START WITH 1
    INCREMENT BY 1
    NO MINVALUE
    NO MAXVALUE
    CACHE 1;


--
-- Name: AssetCategory_id_seq; Type: SEQUENCE OWNED BY; Schema: public; Owner: -
--

ALTER SEQUENCE public."AssetCategory_id_seq" OWNED BY public."AssetCategory".id;


--
-- Name: AssetEvent; Type: TABLE; Schema: public; Owner: -
--

CREATE TABLE public."AssetEvent" (
    id integer NOT NULL,
    "assetId" integer NOT NULL,
    "userId" integer NOT NULL,
    type public."AssetEventType" NOT NULL,
    "fromValue" character varying(50),
    "toValue" character varying(50),
    description character varying(500) NOT NULL,
    "createdAt" timestamp(3) without time zone DEFAULT CURRENT_TIMESTAMP NOT NULL
);


--
-- Name: AssetEvent_id_seq; Type: SEQUENCE; Schema: public; Owner: -
--

CREATE SEQUENCE public."AssetEvent_id_seq"
    AS integer
    START WITH 1
    INCREMENT BY 1
    NO MINVALUE
    NO MAXVALUE
    CACHE 1;


--
-- Name: AssetEvent_id_seq; Type: SEQUENCE OWNED BY; Schema: public; Owner: -
--

ALTER SEQUENCE public."AssetEvent_id_seq" OWNED BY public."AssetEvent".id;


--
-- Name: Asset_id_seq; Type: SEQUENCE; Schema: public; Owner: -
--

CREATE SEQUENCE public."Asset_id_seq"
    AS integer
    START WITH 1
    INCREMENT BY 1
    NO MINVALUE
    NO MAXVALUE
    CACHE 1;


--
-- Name: Asset_id_seq; Type: SEQUENCE OWNED BY; Schema: public; Owner: -
--

ALTER SEQUENCE public."Asset_id_seq" OWNED BY public."Asset".id;


--
-- Name: Boardroom; Type: TABLE; Schema: public; Owner: -
--

CREATE TABLE public."Boardroom" (
    id integer NOT NULL,
    "officeId" integer NOT NULL,
    name character varying(100) NOT NULL,
    location character varying(150),
    capacity integer DEFAULT 10 NOT NULL,
    "openMinute" integer DEFAULT 540 NOT NULL,
    "closeMinute" integer DEFAULT 1140 NOT NULL,
    "workingDays" character varying(20) DEFAULT '1,2,3,4,5,6'::character varying NOT NULL,
    "isActive" boolean DEFAULT true NOT NULL,
    notice character varying(255),
    "createdAt" timestamp(3) without time zone DEFAULT CURRENT_TIMESTAMP NOT NULL,
    "updatedAt" timestamp(3) without time zone NOT NULL
);


--
-- Name: BoardroomBooking; Type: TABLE; Schema: public; Owner: -
--

CREATE TABLE public."BoardroomBooking" (
    id integer NOT NULL,
    "officeId" integer NOT NULL,
    "boardroomId" integer NOT NULL,
    "userId" integer NOT NULL,
    type public."BookingType" DEFAULT 'MEETING'::public."BookingType" NOT NULL,
    title character varying(150) NOT NULL,
    notes character varying(500),
    attendees integer DEFAULT 1 NOT NULL,
    date date NOT NULL,
    "startMinute" integer NOT NULL,
    "endMinute" integer NOT NULL,
    status public."BookingStatus" DEFAULT 'PENDING'::public."BookingStatus" NOT NULL,
    "rejectionReason" character varying(255),
    "cancellationReason" character varying(255),
    "reviewedById" integer,
    "reviewedAt" timestamp(3) without time zone,
    "createdAt" timestamp(3) without time zone DEFAULT CURRENT_TIMESTAMP NOT NULL,
    "updatedAt" timestamp(3) without time zone NOT NULL
);


--
-- Name: BoardroomBooking_id_seq; Type: SEQUENCE; Schema: public; Owner: -
--

CREATE SEQUENCE public."BoardroomBooking_id_seq"
    AS integer
    START WITH 1
    INCREMENT BY 1
    NO MINVALUE
    NO MAXVALUE
    CACHE 1;


--
-- Name: BoardroomBooking_id_seq; Type: SEQUENCE OWNED BY; Schema: public; Owner: -
--

ALTER SEQUENCE public."BoardroomBooking_id_seq" OWNED BY public."BoardroomBooking".id;


--
-- Name: Boardroom_id_seq; Type: SEQUENCE; Schema: public; Owner: -
--

CREATE SEQUENCE public."Boardroom_id_seq"
    AS integer
    START WITH 1
    INCREMENT BY 1
    NO MINVALUE
    NO MAXVALUE
    CACHE 1;


--
-- Name: Boardroom_id_seq; Type: SEQUENCE OWNED BY; Schema: public; Owner: -
--

ALTER SEQUENCE public."Boardroom_id_seq" OWNED BY public."Boardroom".id;


--
-- Name: Car; Type: TABLE; Schema: public; Owner: -
--

CREATE TABLE public."Car" (
    id integer NOT NULL,
    "officeId" integer NOT NULL,
    name character varying(100) NOT NULL,
    "registrationNumber" character varying(20) NOT NULL,
    color character varying(30),
    seats integer DEFAULT 4 NOT NULL,
    "fuelType" character varying(20),
    "defaultDriverName" character varying(100),
    "defaultDriverPhone" character varying(20),
    status public."CarStatus" DEFAULT 'ACTIVE'::public."CarStatus" NOT NULL,
    notes character varying(500),
    "isActive" boolean DEFAULT true NOT NULL,
    "createdAt" timestamp(3) without time zone DEFAULT CURRENT_TIMESTAMP NOT NULL,
    "updatedAt" timestamp(3) without time zone NOT NULL
);


--
-- Name: CarRequest; Type: TABLE; Schema: public; Owner: -
--

CREATE TABLE public."CarRequest" (
    id integer NOT NULL,
    "officeId" integer NOT NULL,
    "userId" integer NOT NULL,
    "carId" integer,
    purpose character varying(200) NOT NULL,
    "pickupLocation" character varying(200) NOT NULL,
    "dropLocation" character varying(200) NOT NULL,
    date date NOT NULL,
    "startMinute" integer NOT NULL,
    "endMinute" integer NOT NULL,
    passengers integer DEFAULT 1 NOT NULL,
    notes character varying(500),
    status public."CarRequestStatus" DEFAULT 'PENDING'::public."CarRequestStatus" NOT NULL,
    "driverName" character varying(100),
    "driverPhone" character varying(20),
    "adminNote" character varying(500),
    "rejectionReason" character varying(255),
    "cancellationReason" character varying(255),
    "assignedById" integer,
    "assignedAt" timestamp(3) without time zone,
    "whatsappSentAt" timestamp(3) without time zone,
    "completedAt" timestamp(3) without time zone,
    "createdAt" timestamp(3) without time zone DEFAULT CURRENT_TIMESTAMP NOT NULL,
    "updatedAt" timestamp(3) without time zone NOT NULL
);


--
-- Name: CarRequest_id_seq; Type: SEQUENCE; Schema: public; Owner: -
--

CREATE SEQUENCE public."CarRequest_id_seq"
    AS integer
    START WITH 1
    INCREMENT BY 1
    NO MINVALUE
    NO MAXVALUE
    CACHE 1;


--
-- Name: CarRequest_id_seq; Type: SEQUENCE OWNED BY; Schema: public; Owner: -
--

ALTER SEQUENCE public."CarRequest_id_seq" OWNED BY public."CarRequest".id;


--
-- Name: Car_id_seq; Type: SEQUENCE; Schema: public; Owner: -
--

CREATE SEQUENCE public."Car_id_seq"
    AS integer
    START WITH 1
    INCREMENT BY 1
    NO MINVALUE
    NO MAXVALUE
    CACHE 1;


--
-- Name: Car_id_seq; Type: SEQUENCE OWNED BY; Schema: public; Owner: -
--

ALTER SEQUENCE public."Car_id_seq" OWNED BY public."Car".id;


--
-- Name: InventoryCategory; Type: TABLE; Schema: public; Owner: -
--

CREATE TABLE public."InventoryCategory" (
    id integer NOT NULL,
    name character varying(100) NOT NULL,
    code character varying(20) NOT NULL,
    description character varying(255),
    "sortOrder" integer DEFAULT 0 NOT NULL,
    "createdAt" timestamp(3) without time zone DEFAULT CURRENT_TIMESTAMP NOT NULL
);


--
-- Name: InventoryCategory_id_seq; Type: SEQUENCE; Schema: public; Owner: -
--

CREATE SEQUENCE public."InventoryCategory_id_seq"
    AS integer
    START WITH 1
    INCREMENT BY 1
    NO MINVALUE
    NO MAXVALUE
    CACHE 1;


--
-- Name: InventoryCategory_id_seq; Type: SEQUENCE OWNED BY; Schema: public; Owner: -
--

ALTER SEQUENCE public."InventoryCategory_id_seq" OWNED BY public."InventoryCategory".id;


--
-- Name: InventoryItem; Type: TABLE; Schema: public; Owner: -
--

CREATE TABLE public."InventoryItem" (
    id integer NOT NULL,
    "officeId" integer NOT NULL,
    name character varying(150) NOT NULL,
    "categoryId" integer NOT NULL,
    description character varying(500),
    unit character varying(30) NOT NULL,
    quantity numeric(12,2) DEFAULT 0 NOT NULL,
    "minStockLevel" numeric(12,2) DEFAULT 0 NOT NULL,
    location character varying(150),
    "isActive" boolean DEFAULT true NOT NULL,
    "createdAt" timestamp(3) without time zone DEFAULT CURRENT_TIMESTAMP NOT NULL,
    "updatedAt" timestamp(3) without time zone NOT NULL
);


--
-- Name: InventoryItem_id_seq; Type: SEQUENCE; Schema: public; Owner: -
--

CREATE SEQUENCE public."InventoryItem_id_seq"
    AS integer
    START WITH 1
    INCREMENT BY 1
    NO MINVALUE
    NO MAXVALUE
    CACHE 1;


--
-- Name: InventoryItem_id_seq; Type: SEQUENCE OWNED BY; Schema: public; Owner: -
--

ALTER SEQUENCE public."InventoryItem_id_seq" OWNED BY public."InventoryItem".id;


--
-- Name: InventoryTransaction; Type: TABLE; Schema: public; Owner: -
--

CREATE TABLE public."InventoryTransaction" (
    id integer NOT NULL,
    "officeId" integer NOT NULL,
    "itemId" integer NOT NULL,
    "userId" integer NOT NULL,
    type public."InventoryTransactionType" NOT NULL,
    quantity numeric(12,2) NOT NULL,
    "balanceAfter" numeric(12,2) NOT NULL,
    note character varying(255),
    "createdAt" timestamp(3) without time zone DEFAULT CURRENT_TIMESTAMP NOT NULL
);


--
-- Name: InventoryTransaction_id_seq; Type: SEQUENCE; Schema: public; Owner: -
--

CREATE SEQUENCE public."InventoryTransaction_id_seq"
    AS integer
    START WITH 1
    INCREMENT BY 1
    NO MINVALUE
    NO MAXVALUE
    CACHE 1;


--
-- Name: InventoryTransaction_id_seq; Type: SEQUENCE OWNED BY; Schema: public; Owner: -
--

ALTER SEQUENCE public."InventoryTransaction_id_seq" OWNED BY public."InventoryTransaction".id;


--
-- Name: Notification; Type: TABLE; Schema: public; Owner: -
--

CREATE TABLE public."Notification" (
    id integer NOT NULL,
    "userId" integer NOT NULL,
    type public."NotificationType" DEFAULT 'INFO'::public."NotificationType" NOT NULL,
    title character varying(150) NOT NULL,
    message character varying(500) NOT NULL,
    link character varying(255),
    "isRead" boolean DEFAULT false NOT NULL,
    "createdAt" timestamp(3) without time zone DEFAULT CURRENT_TIMESTAMP NOT NULL
);


--
-- Name: Notification_id_seq; Type: SEQUENCE; Schema: public; Owner: -
--

CREATE SEQUENCE public."Notification_id_seq"
    AS integer
    START WITH 1
    INCREMENT BY 1
    NO MINVALUE
    NO MAXVALUE
    CACHE 1;


--
-- Name: Notification_id_seq; Type: SEQUENCE OWNED BY; Schema: public; Owner: -
--

ALTER SEQUENCE public."Notification_id_seq" OWNED BY public."Notification".id;


--
-- Name: Office; Type: TABLE; Schema: public; Owner: -
--

CREATE TABLE public."Office" (
    id integer NOT NULL,
    name character varying(100) NOT NULL,
    city character varying(100),
    address character varying(255),
    "isActive" boolean DEFAULT true NOT NULL,
    "createdAt" timestamp(3) without time zone DEFAULT CURRENT_TIMESTAMP NOT NULL,
    "updatedAt" timestamp(3) without time zone NOT NULL
);


--
-- Name: Office_id_seq; Type: SEQUENCE; Schema: public; Owner: -
--

CREATE SEQUENCE public."Office_id_seq"
    AS integer
    START WITH 1
    INCREMENT BY 1
    NO MINVALUE
    NO MAXVALUE
    CACHE 1;


--
-- Name: Office_id_seq; Type: SEQUENCE OWNED BY; Schema: public; Owner: -
--

ALTER SEQUENCE public."Office_id_seq" OWNED BY public."Office".id;


--
-- Name: User; Type: TABLE; Schema: public; Owner: -
--

CREATE TABLE public."User" (
    id integer NOT NULL,
    "officeId" integer NOT NULL,
    name character varying(100) NOT NULL,
    email character varying(191) NOT NULL,
    "passwordHash" character varying(255) NOT NULL,
    role public."Role" DEFAULT 'EMPLOYEE'::public."Role" NOT NULL,
    "isOwner" boolean DEFAULT false NOT NULL,
    department character varying(100),
    phone character varying(20),
    "isActive" boolean DEFAULT true NOT NULL,
    "sessionVersion" integer DEFAULT 0 NOT NULL,
    "lastLoginAt" timestamp(3) without time zone,
    "createdAt" timestamp(3) without time zone DEFAULT CURRENT_TIMESTAMP NOT NULL,
    "updatedAt" timestamp(3) without time zone NOT NULL
);


--
-- Name: User_id_seq; Type: SEQUENCE; Schema: public; Owner: -
--

CREATE SEQUENCE public."User_id_seq"
    AS integer
    START WITH 1
    INCREMENT BY 1
    NO MINVALUE
    NO MAXVALUE
    CACHE 1;


--
-- Name: User_id_seq; Type: SEQUENCE OWNED BY; Schema: public; Owner: -
--

ALTER SEQUENCE public."User_id_seq" OWNED BY public."User".id;


--
-- Name: _prisma_migrations; Type: TABLE; Schema: public; Owner: -
--

CREATE TABLE public._prisma_migrations (
    id character varying(36) NOT NULL,
    checksum character varying(64) NOT NULL,
    finished_at timestamp with time zone,
    migration_name character varying(255) NOT NULL,
    logs text,
    rolled_back_at timestamp with time zone,
    started_at timestamp with time zone DEFAULT now() NOT NULL,
    applied_steps_count integer DEFAULT 0 NOT NULL
);


--
-- Name: ActivityLog id; Type: DEFAULT; Schema: public; Owner: -
--

ALTER TABLE ONLY public."ActivityLog" ALTER COLUMN id SET DEFAULT nextval('public."ActivityLog_id_seq"'::regclass);


--
-- Name: Asset id; Type: DEFAULT; Schema: public; Owner: -
--

ALTER TABLE ONLY public."Asset" ALTER COLUMN id SET DEFAULT nextval('public."Asset_id_seq"'::regclass);


--
-- Name: AssetAssignment id; Type: DEFAULT; Schema: public; Owner: -
--

ALTER TABLE ONLY public."AssetAssignment" ALTER COLUMN id SET DEFAULT nextval('public."AssetAssignment_id_seq"'::regclass);


--
-- Name: AssetCategory id; Type: DEFAULT; Schema: public; Owner: -
--

ALTER TABLE ONLY public."AssetCategory" ALTER COLUMN id SET DEFAULT nextval('public."AssetCategory_id_seq"'::regclass);


--
-- Name: AssetEvent id; Type: DEFAULT; Schema: public; Owner: -
--

ALTER TABLE ONLY public."AssetEvent" ALTER COLUMN id SET DEFAULT nextval('public."AssetEvent_id_seq"'::regclass);


--
-- Name: Boardroom id; Type: DEFAULT; Schema: public; Owner: -
--

ALTER TABLE ONLY public."Boardroom" ALTER COLUMN id SET DEFAULT nextval('public."Boardroom_id_seq"'::regclass);


--
-- Name: BoardroomBooking id; Type: DEFAULT; Schema: public; Owner: -
--

ALTER TABLE ONLY public."BoardroomBooking" ALTER COLUMN id SET DEFAULT nextval('public."BoardroomBooking_id_seq"'::regclass);


--
-- Name: Car id; Type: DEFAULT; Schema: public; Owner: -
--

ALTER TABLE ONLY public."Car" ALTER COLUMN id SET DEFAULT nextval('public."Car_id_seq"'::regclass);


--
-- Name: CarRequest id; Type: DEFAULT; Schema: public; Owner: -
--

ALTER TABLE ONLY public."CarRequest" ALTER COLUMN id SET DEFAULT nextval('public."CarRequest_id_seq"'::regclass);


--
-- Name: InventoryCategory id; Type: DEFAULT; Schema: public; Owner: -
--

ALTER TABLE ONLY public."InventoryCategory" ALTER COLUMN id SET DEFAULT nextval('public."InventoryCategory_id_seq"'::regclass);


--
-- Name: InventoryItem id; Type: DEFAULT; Schema: public; Owner: -
--

ALTER TABLE ONLY public."InventoryItem" ALTER COLUMN id SET DEFAULT nextval('public."InventoryItem_id_seq"'::regclass);


--
-- Name: InventoryTransaction id; Type: DEFAULT; Schema: public; Owner: -
--

ALTER TABLE ONLY public."InventoryTransaction" ALTER COLUMN id SET DEFAULT nextval('public."InventoryTransaction_id_seq"'::regclass);


--
-- Name: Notification id; Type: DEFAULT; Schema: public; Owner: -
--

ALTER TABLE ONLY public."Notification" ALTER COLUMN id SET DEFAULT nextval('public."Notification_id_seq"'::regclass);


--
-- Name: Office id; Type: DEFAULT; Schema: public; Owner: -
--

ALTER TABLE ONLY public."Office" ALTER COLUMN id SET DEFAULT nextval('public."Office_id_seq"'::regclass);


--
-- Name: User id; Type: DEFAULT; Schema: public; Owner: -
--

ALTER TABLE ONLY public."User" ALTER COLUMN id SET DEFAULT nextval('public."User_id_seq"'::regclass);


--
-- Data for Name: ActivityLog; Type: TABLE DATA; Schema: public; Owner: -
--

INSERT INTO public."ActivityLog" VALUES (1, 1, 1, 'SETUP', 'Office', 1, 'Setup', '2026-12-18 06:10:49.717');


--
-- Data for Name: Asset; Type: TABLE DATA; Schema: public; Owner: -
--

INSERT INTO public."Asset" VALUES (1, 1, 'Conference Table', 1, 'FUR-001', 'Godrej Interio', NULL, NULL, 'Boardroom', 'GOOD', 'AVAILABLE', NULL, true, '2026-12-18 06:10:49.519', '2026-12-18 06:10:49.519');
INSERT INTO public."Asset" VALUES (2, 1, 'Reception Desk', 1, 'FUR-002', 'Featherlite', NULL, NULL, 'Reception', 'GOOD', 'AVAILABLE', NULL, true, '2026-12-18 06:10:49.525', '2026-12-18 06:10:49.525');
INSERT INTO public."Asset" VALUES (3, 1, 'Ergonomic Chair', 2, 'FUR-101', 'Featherlite Optima', NULL, NULL, 'Workstation Bay A', 'GOOD', 'AVAILABLE', NULL, true, '2026-12-18 06:10:49.528', '2026-12-18 06:10:49.528');
INSERT INTO public."Asset" VALUES (4, 1, 'Ergonomic Chair', 2, 'FUR-102', 'Featherlite Optima', NULL, NULL, 'Workstation Bay A', 'GOOD', 'AVAILABLE', NULL, true, '2026-12-18 06:10:49.53', '2026-12-18 06:10:49.53');
INSERT INTO public."Asset" VALUES (5, 1, 'Main Door Key', 3, 'KEY-001', NULL, NULL, NULL, 'Admin drawer', 'GOOD', 'AVAILABLE', NULL, true, '2026-12-18 06:10:49.535', '2026-12-18 06:10:49.535');
INSERT INTO public."Asset" VALUES (6, 1, 'Server Room Key', 3, 'KEY-002', NULL, NULL, NULL, 'Admin drawer', 'GOOD', 'AVAILABLE', NULL, true, '2026-12-18 06:10:49.537', '2026-12-18 06:10:49.537');
INSERT INTO public."Asset" VALUES (7, 1, 'LED Panel Light', 4, 'LGT-001', 'Philips 36W', NULL, NULL, 'Boardroom ceiling', 'GOOD', 'AVAILABLE', NULL, true, '2026-12-18 06:10:49.539', '2026-12-18 06:10:49.539');
INSERT INTO public."Asset" VALUES (8, 1, 'LED Panel Light', 4, 'LGT-002', 'Philips 36W', NULL, NULL, 'Pantry ceiling', 'DAMAGED', 'UNDER_MAINTENANCE', NULL, true, '2026-12-18 06:10:49.542', '2026-12-18 06:10:49.542');
INSERT INTO public."Asset" VALUES (10, 1, 'Laptop', 6, 'IT-LAP-002', 'Lenovo ThinkPad E14', 'LTPE14K22', NULL, 'IT store', 'GOOD', 'AVAILABLE', NULL, true, '2026-12-18 06:10:49.546', '2026-12-18 06:10:49.546');
INSERT INTO public."Asset" VALUES (11, 1, 'Laptop', 6, 'IT-LAP-003', 'HP ProBook 440 G10', 'HPPB44077', NULL, 'IT store', 'GOOD', 'AVAILABLE', NULL, true, '2026-12-18 06:10:49.548', '2026-12-18 06:10:49.548');
INSERT INTO public."Asset" VALUES (12, 1, 'Desktop', 7, 'IT-DSK-001', 'HP ProDesk 400 G9', 'HPD400G9A', NULL, 'Accounts', 'GOOD', 'AVAILABLE', NULL, true, '2026-12-18 06:10:49.549', '2026-12-18 06:10:49.549');
INSERT INTO public."Asset" VALUES (13, 1, 'Monitor 24"', 8, 'IT-MON-001', 'Dell P2422H', 'DP2422H771', NULL, 'IT store', 'GOOD', 'AVAILABLE', NULL, true, '2026-12-18 06:10:49.551', '2026-12-18 06:10:49.551');
INSERT INTO public."Asset" VALUES (14, 1, 'Monitor 24"', 8, 'IT-MON-002', 'LG 24MP60G', 'LG24MP883', NULL, 'IT store', 'GOOD', 'AVAILABLE', NULL, true, '2026-12-18 06:10:49.553', '2026-12-18 06:10:49.553');
INSERT INTO public."Asset" VALUES (15, 1, 'Wireless Keyboard', 9, 'IT-KBD-001', 'Logitech K270', NULL, NULL, 'IT store', 'GOOD', 'AVAILABLE', NULL, true, '2026-12-18 06:10:49.554', '2026-12-18 06:10:49.554');
INSERT INTO public."Asset" VALUES (16, 1, 'Wireless Mouse', 10, 'IT-MSE-001', 'Logitech M235', NULL, NULL, 'IT store', 'GOOD', 'AVAILABLE', NULL, true, '2026-12-18 06:10:49.556', '2026-12-18 06:10:49.556');
INSERT INTO public."Asset" VALUES (17, 1, 'Laser Printer', 11, 'IT-PRN-001', 'HP LaserJet Pro M126nw', 'HPLJ126Q2', NULL, 'Printer room', 'GOOD', 'AVAILABLE', NULL, true, '2026-12-18 06:10:49.558', '2026-12-18 06:10:49.558');
INSERT INTO public."Asset" VALUES (18, 1, 'Projector', 12, 'IT-OTH-001', 'Epson EB-X51', 'EPX51P009', NULL, 'Boardroom', 'GOOD', 'AVAILABLE', NULL, true, '2026-12-18 06:10:49.56', '2026-12-18 06:10:49.56');
INSERT INTO public."Asset" VALUES (19, 3, 'Conference Table', 1, 'FUR-001', 'Godrej Interio', NULL, NULL, 'Boardroom', 'GOOD', 'AVAILABLE', NULL, true, '2026-12-18 06:10:49.623', '2026-12-18 06:10:49.623');
INSERT INTO public."Asset" VALUES (20, 3, 'Reception Desk', 1, 'FUR-002', 'Featherlite', NULL, NULL, 'Reception', 'GOOD', 'AVAILABLE', NULL, true, '2026-12-18 06:10:49.626', '2026-12-18 06:10:49.626');
INSERT INTO public."Asset" VALUES (21, 3, 'Ergonomic Chair', 2, 'FUR-101', 'Featherlite Optima', NULL, NULL, 'Workstation Bay A', 'GOOD', 'AVAILABLE', NULL, true, '2026-12-18 06:10:49.63', '2026-12-18 06:10:49.63');
INSERT INTO public."Asset" VALUES (22, 3, 'Ergonomic Chair', 2, 'FUR-102', 'Featherlite Optima', NULL, NULL, 'Workstation Bay A', 'GOOD', 'AVAILABLE', NULL, true, '2026-12-18 06:10:49.632', '2026-12-18 06:10:49.632');
INSERT INTO public."Asset" VALUES (23, 3, 'Main Door Key', 3, 'KEY-001', NULL, NULL, NULL, 'Admin drawer', 'GOOD', 'AVAILABLE', NULL, true, '2026-12-18 06:10:49.636', '2026-12-18 06:10:49.636');
INSERT INTO public."Asset" VALUES (24, 3, 'Server Room Key', 3, 'KEY-002', NULL, NULL, NULL, 'Admin drawer', 'GOOD', 'AVAILABLE', NULL, true, '2026-12-18 06:10:49.638', '2026-12-18 06:10:49.638');
INSERT INTO public."Asset" VALUES (25, 3, 'LED Panel Light', 4, 'LGT-001', 'Philips 36W', NULL, NULL, 'Boardroom ceiling', 'GOOD', 'AVAILABLE', NULL, true, '2026-12-18 06:10:49.639', '2026-12-18 06:10:49.639');
INSERT INTO public."Asset" VALUES (26, 3, 'LED Panel Light', 4, 'LGT-002', 'Philips 36W', NULL, NULL, 'Pantry ceiling', 'DAMAGED', 'UNDER_MAINTENANCE', NULL, true, '2026-12-18 06:10:49.641', '2026-12-18 06:10:49.641');
INSERT INTO public."Asset" VALUES (27, 3, 'Laptop', 6, 'IT-LAP-001', 'Dell Latitude 5440', 'DL5440X91', NULL, 'IT store', 'GOOD', 'AVAILABLE', NULL, true, '2026-12-18 06:10:49.644', '2026-12-18 06:10:49.644');
INSERT INTO public."Asset" VALUES (28, 3, 'Laptop', 6, 'IT-LAP-002', 'Lenovo ThinkPad E14', 'LTPE14K22', NULL, 'IT store', 'GOOD', 'AVAILABLE', NULL, true, '2026-12-18 06:10:49.646', '2026-12-18 06:10:49.646');
INSERT INTO public."Asset" VALUES (29, 3, 'Laptop', 6, 'IT-LAP-003', 'HP ProBook 440 G10', 'HPPB44077', NULL, 'IT store', 'GOOD', 'AVAILABLE', NULL, true, '2026-12-18 06:10:49.648', '2026-12-18 06:10:49.648');
INSERT INTO public."Asset" VALUES (30, 3, 'Desktop', 7, 'IT-DSK-001', 'HP ProDesk 400 G9', 'HPD400G9A', NULL, 'Accounts', 'GOOD', 'AVAILABLE', NULL, true, '2026-12-18 06:10:49.65', '2026-12-18 06:10:49.65');
INSERT INTO public."Asset" VALUES (31, 3, 'Monitor 24"', 8, 'IT-MON-001', 'Dell P2422H', 'DP2422H771', NULL, 'IT store', 'GOOD', 'AVAILABLE', NULL, true, '2026-12-18 06:10:49.653', '2026-12-18 06:10:49.653');
INSERT INTO public."Asset" VALUES (32, 3, 'Monitor 24"', 8, 'IT-MON-002', 'LG 24MP60G', 'LG24MP883', NULL, 'IT store', 'GOOD', 'AVAILABLE', NULL, true, '2026-12-18 06:10:49.658', '2026-12-18 06:10:49.658');
INSERT INTO public."Asset" VALUES (33, 3, 'Wireless Keyboard', 9, 'IT-KBD-001', 'Logitech K270', NULL, NULL, 'IT store', 'GOOD', 'AVAILABLE', NULL, true, '2026-12-18 06:10:49.661', '2026-12-18 06:10:49.661');
INSERT INTO public."Asset" VALUES (34, 3, 'Wireless Mouse', 10, 'IT-MSE-001', 'Logitech M235', NULL, NULL, 'IT store', 'GOOD', 'AVAILABLE', NULL, true, '2026-12-18 06:10:49.663', '2026-12-18 06:10:49.663');
INSERT INTO public."Asset" VALUES (35, 3, 'Laser Printer', 11, 'IT-PRN-001', 'HP LaserJet Pro M126nw', 'HPLJ126Q2', NULL, 'Printer room', 'GOOD', 'AVAILABLE', NULL, true, '2026-12-18 06:10:49.667', '2026-12-18 06:10:49.667');
INSERT INTO public."Asset" VALUES (36, 3, 'Projector', 12, 'IT-OTH-001', 'Epson EB-X51', 'EPX51P009', NULL, 'Boardroom', 'GOOD', 'AVAILABLE', NULL, true, '2026-12-18 06:10:49.67', '2026-12-18 06:10:49.67');
INSERT INTO public."Asset" VALUES (9, 1, 'Laptop', 6, 'IT-LAP-001', 'Dell Latitude 5440', 'DL5440X91', NULL, 'IT store', 'GOOD', 'ASSIGNED', NULL, true, '2026-12-18 06:10:49.544', '2026-12-18 06:10:49.692');


--
-- Data for Name: AssetAssignment; Type: TABLE DATA; Schema: public; Owner: -
--

INSERT INTO public."AssetAssignment" VALUES (1, 9, 6, 1, '2026-12-01', NULL, NULL, 'GOOD', NULL, NULL, NULL, '2026-12-18 06:10:49.695', '2026-12-18 06:10:49.695');


--
-- Data for Name: AssetCategory; Type: TABLE DATA; Schema: public; Owner: -
--

INSERT INTO public."AssetCategory" VALUES (1, 'Fixed Furniture', 'GENERAL', false, 1, '2026-12-18 06:10:23.104');
INSERT INTO public."AssetCategory" VALUES (2, 'Movable Furniture', 'GENERAL', true, 2, '2026-12-18 06:10:23.109');
INSERT INTO public."AssetCategory" VALUES (3, 'Keys', 'GENERAL', true, 3, '2026-12-18 06:10:23.112');
INSERT INTO public."AssetCategory" VALUES (4, 'Lights', 'GENERAL', false, 4, '2026-12-18 06:10:23.115');
INSERT INTO public."AssetCategory" VALUES (5, 'Other Office Assets', 'GENERAL', true, 5, '2026-12-18 06:10:23.118');
INSERT INTO public."AssetCategory" VALUES (6, 'Laptop', 'IT', true, 10, '2026-12-18 06:10:23.123');
INSERT INTO public."AssetCategory" VALUES (7, 'Desktop', 'IT', true, 11, '2026-12-18 06:10:23.127');
INSERT INTO public."AssetCategory" VALUES (8, 'Monitor', 'IT', true, 12, '2026-12-18 06:10:23.131');
INSERT INTO public."AssetCategory" VALUES (9, 'Keyboard', 'IT', true, 13, '2026-12-18 06:10:23.133');
INSERT INTO public."AssetCategory" VALUES (10, 'Mouse', 'IT', true, 14, '2026-12-18 06:10:23.137');
INSERT INTO public."AssetCategory" VALUES (11, 'Printer', 'IT', true, 15, '2026-12-18 06:10:23.14');
INSERT INTO public."AssetCategory" VALUES (12, 'Other IT Equipment', 'IT', true, 16, '2026-12-18 06:10:23.142');


--
-- Data for Name: AssetEvent; Type: TABLE DATA; Schema: public; Owner: -
--

INSERT INTO public."AssetEvent" VALUES (1, 1, 1, 'CREATED', NULL, NULL, 'Asset FUR-001 registered', '2026-12-18 06:10:49.523');
INSERT INTO public."AssetEvent" VALUES (2, 2, 1, 'CREATED', NULL, NULL, 'Asset FUR-002 registered', '2026-12-18 06:10:49.526');
INSERT INTO public."AssetEvent" VALUES (3, 3, 1, 'CREATED', NULL, NULL, 'Asset FUR-101 registered', '2026-12-18 06:10:49.529');
INSERT INTO public."AssetEvent" VALUES (4, 4, 1, 'CREATED', NULL, NULL, 'Asset FUR-102 registered', '2026-12-18 06:10:49.531');
INSERT INTO public."AssetEvent" VALUES (5, 5, 1, 'CREATED', NULL, NULL, 'Asset KEY-001 registered', '2026-12-18 06:10:49.537');
INSERT INTO public."AssetEvent" VALUES (6, 6, 1, 'CREATED', NULL, NULL, 'Asset KEY-002 registered', '2026-12-18 06:10:49.538');
INSERT INTO public."AssetEvent" VALUES (7, 7, 1, 'CREATED', NULL, NULL, 'Asset LGT-001 registered', '2026-12-18 06:10:49.54');
INSERT INTO public."AssetEvent" VALUES (8, 8, 1, 'CREATED', NULL, NULL, 'Asset LGT-002 registered', '2026-12-18 06:10:49.543');
INSERT INTO public."AssetEvent" VALUES (9, 9, 1, 'CREATED', NULL, NULL, 'Asset IT-LAP-001 registered', '2026-12-18 06:10:49.545');
INSERT INTO public."AssetEvent" VALUES (10, 10, 1, 'CREATED', NULL, NULL, 'Asset IT-LAP-002 registered', '2026-12-18 06:10:49.547');
INSERT INTO public."AssetEvent" VALUES (11, 11, 1, 'CREATED', NULL, NULL, 'Asset IT-LAP-003 registered', '2026-12-18 06:10:49.548');
INSERT INTO public."AssetEvent" VALUES (12, 12, 1, 'CREATED', NULL, NULL, 'Asset IT-DSK-001 registered', '2026-12-18 06:10:49.55');
INSERT INTO public."AssetEvent" VALUES (13, 13, 1, 'CREATED', NULL, NULL, 'Asset IT-MON-001 registered', '2026-12-18 06:10:49.552');
INSERT INTO public."AssetEvent" VALUES (14, 14, 1, 'CREATED', NULL, NULL, 'Asset IT-MON-002 registered', '2026-12-18 06:10:49.554');
INSERT INTO public."AssetEvent" VALUES (15, 15, 1, 'CREATED', NULL, NULL, 'Asset IT-KBD-001 registered', '2026-12-18 06:10:49.555');
INSERT INTO public."AssetEvent" VALUES (16, 16, 1, 'CREATED', NULL, NULL, 'Asset IT-MSE-001 registered', '2026-12-18 06:10:49.557');
INSERT INTO public."AssetEvent" VALUES (17, 17, 1, 'CREATED', NULL, NULL, 'Asset IT-PRN-001 registered', '2026-12-18 06:10:49.559');
INSERT INTO public."AssetEvent" VALUES (18, 18, 1, 'CREATED', NULL, NULL, 'Asset IT-OTH-001 registered', '2026-12-18 06:10:49.56');
INSERT INTO public."AssetEvent" VALUES (19, 19, 4, 'CREATED', NULL, NULL, 'Asset FUR-001 registered', '2026-12-18 06:10:49.625');
INSERT INTO public."AssetEvent" VALUES (20, 20, 4, 'CREATED', NULL, NULL, 'Asset FUR-002 registered', '2026-12-18 06:10:49.628');
INSERT INTO public."AssetEvent" VALUES (21, 21, 4, 'CREATED', NULL, NULL, 'Asset FUR-101 registered', '2026-12-18 06:10:49.631');
INSERT INTO public."AssetEvent" VALUES (22, 22, 4, 'CREATED', NULL, NULL, 'Asset FUR-102 registered', '2026-12-18 06:10:49.634');
INSERT INTO public."AssetEvent" VALUES (23, 23, 4, 'CREATED', NULL, NULL, 'Asset KEY-001 registered', '2026-12-18 06:10:49.637');
INSERT INTO public."AssetEvent" VALUES (24, 24, 4, 'CREATED', NULL, NULL, 'Asset KEY-002 registered', '2026-12-18 06:10:49.639');
INSERT INTO public."AssetEvent" VALUES (25, 25, 4, 'CREATED', NULL, NULL, 'Asset LGT-001 registered', '2026-12-18 06:10:49.64');
INSERT INTO public."AssetEvent" VALUES (26, 26, 4, 'CREATED', NULL, NULL, 'Asset LGT-002 registered', '2026-12-18 06:10:49.642');
INSERT INTO public."AssetEvent" VALUES (27, 27, 4, 'CREATED', NULL, NULL, 'Asset IT-LAP-001 registered', '2026-12-18 06:10:49.645');
INSERT INTO public."AssetEvent" VALUES (28, 28, 4, 'CREATED', NULL, NULL, 'Asset IT-LAP-002 registered', '2026-12-18 06:10:49.647');
INSERT INTO public."AssetEvent" VALUES (29, 29, 4, 'CREATED', NULL, NULL, 'Asset IT-LAP-003 registered', '2026-12-18 06:10:49.649');
INSERT INTO public."AssetEvent" VALUES (30, 30, 4, 'CREATED', NULL, NULL, 'Asset IT-DSK-001 registered', '2026-12-18 06:10:49.652');
INSERT INTO public."AssetEvent" VALUES (31, 31, 4, 'CREATED', NULL, NULL, 'Asset IT-MON-001 registered', '2026-12-18 06:10:49.656');
INSERT INTO public."AssetEvent" VALUES (32, 32, 4, 'CREATED', NULL, NULL, 'Asset IT-MON-002 registered', '2026-12-18 06:10:49.66');
INSERT INTO public."AssetEvent" VALUES (33, 33, 4, 'CREATED', NULL, NULL, 'Asset IT-KBD-001 registered', '2026-12-18 06:10:49.662');
INSERT INTO public."AssetEvent" VALUES (34, 34, 4, 'CREATED', NULL, NULL, 'Asset IT-MSE-001 registered', '2026-12-18 06:10:49.666');
INSERT INTO public."AssetEvent" VALUES (35, 35, 4, 'CREATED', NULL, NULL, 'Asset IT-PRN-001 registered', '2026-12-18 06:10:49.669');
INSERT INTO public."AssetEvent" VALUES (36, 36, 4, 'CREATED', NULL, NULL, 'Asset IT-OTH-001 registered', '2026-12-18 06:10:49.673');
INSERT INTO public."AssetEvent" VALUES (37, 9, 1, 'ASSIGNED', NULL, NULL, 'Assigned to Emp 0-0', '2026-12-18 06:10:49.699');


--
-- Data for Name: Boardroom; Type: TABLE DATA; Schema: public; Owner: -
--

INSERT INTO public."Boardroom" VALUES (1, 1, 'Main Boardroom', '1st Floor', 12, 540, 1140, '1,2,3,4,5,6', true, NULL, '2026-12-18 06:10:49.408', '2026-12-18 06:10:49.408');
INSERT INTO public."Boardroom" VALUES (2, 2, 'Main Boardroom', '1st Floor', 12, 540, 1140, '1,2,3,4,5,6', true, NULL, '2026-12-18 06:10:49.412', '2026-12-18 06:10:49.412');
INSERT INTO public."Boardroom" VALUES (3, 3, 'Main Boardroom', '1st Floor', 12, 540, 1140, '1,2,3,4,5,6', true, NULL, '2026-12-18 06:10:49.415', '2026-12-18 06:10:49.415');
INSERT INTO public."Boardroom" VALUES (4, 4, 'Main Boardroom', '1st Floor', 12, 540, 1140, '1,2,3,4,5,6', true, NULL, '2026-12-18 06:10:49.417', '2026-12-18 06:10:49.417');


--
-- Data for Name: BoardroomBooking; Type: TABLE DATA; Schema: public; Owner: -
--

INSERT INTO public."BoardroomBooking" VALUES (1, 1, 1, 6, 'MEETING', 'Standup', NULL, 4, '2026-12-20', 600, 660, 'APPROVED', NULL, NULL, 1, '2026-12-18 06:10:49.701', '2026-12-18 06:10:49.702', '2026-12-18 06:10:49.702');
INSERT INTO public."BoardroomBooking" VALUES (2, 1, 1, 6, 'MEETING', 'Overlapping pending', NULL, 2, '2026-12-20', 630, 690, 'PENDING', NULL, NULL, NULL, NULL, '2026-12-18 06:10:49.705', '2026-12-18 06:10:49.705');
INSERT INTO public."BoardroomBooking" VALUES (3, 1, 1, 6, 'MEETING', 'Rejected', NULL, 2, '2026-12-21', 600, 660, 'REJECTED', 'Busy', NULL, 1, '2026-12-18 06:10:49.707', '2026-12-18 06:10:49.707', '2026-12-18 06:10:49.707');


--
-- Data for Name: Car; Type: TABLE DATA; Schema: public; Owner: -
--

INSERT INTO public."Car" VALUES (1, 1, 'Toyota Innova Crysta', 'MH 12 AB 1234', 'White', 6, 'Diesel', 'Ramesh Patil', '+91 98220 11223', 'ACTIVE', NULL, true, '2026-12-18 06:10:49.562', '2026-12-18 06:10:49.562');
INSERT INTO public."Car" VALUES (2, 1, 'Maruti Suzuki Ciaz', 'MH 14 CD 5678', 'Silver', 4, 'Petrol', 'Sunil Jadhav', '+91 98500 44556', 'ACTIVE', NULL, true, '2026-12-18 06:10:49.563', '2026-12-18 06:10:49.563');
INSERT INTO public."Car" VALUES (3, 1, 'Mahindra XUV700', 'MH 12 EF 9012', 'Black', 6, 'Diesel', NULL, NULL, 'ACTIVE', NULL, true, '2026-12-18 06:10:49.565', '2026-12-18 06:10:49.565');
INSERT INTO public."Car" VALUES (4, 3, 'Toyota Innova Crysta', 'MH 12 AB 1234', 'White', 6, 'Diesel', 'Ramesh Patil', '+91 98220 11223', 'ACTIVE', NULL, true, '2026-12-18 06:10:49.675', '2026-12-18 06:10:49.675');
INSERT INTO public."Car" VALUES (5, 3, 'Maruti Suzuki Ciaz', 'MH 14 CD 5678', 'Silver', 4, 'Petrol', 'Sunil Jadhav', '+91 98500 44556', 'ACTIVE', NULL, true, '2026-12-18 06:10:49.676', '2026-12-18 06:10:49.676');
INSERT INTO public."Car" VALUES (6, 3, 'Mahindra XUV700', 'MH 12 EF 9012', 'Black', 6, 'Diesel', NULL, NULL, 'ACTIVE', NULL, true, '2026-12-18 06:10:49.679', '2026-12-18 06:10:49.679');


--
-- Data for Name: CarRequest; Type: TABLE DATA; Schema: public; Owner: -
--

INSERT INTO public."CarRequest" VALUES (1, 1, 6, 1, 'Client visit', 'Office', 'Hinjewadi', '2026-12-19', 600, 720, 1, NULL, 'ASSIGNED', NULL, NULL, NULL, NULL, NULL, 1, '2026-12-18 06:10:49.71', NULL, NULL, '2026-12-18 06:10:49.711', '2026-12-18 06:10:49.711');


--
-- Data for Name: InventoryCategory; Type: TABLE DATA; Schema: public; Owner: -
--

INSERT INTO public."InventoryCategory" VALUES (1, 'Housekeeping (HK)', 'HK', 'Cleaning and hygiene supplies', 1, '2026-12-18 06:10:23.083');
INSERT INTO public."InventoryCategory" VALUES (2, 'Stationery', 'STATIONERY', 'Office stationery and paper', 2, '2026-12-18 06:10:23.093');
INSERT INTO public."InventoryCategory" VALUES (3, 'Pantry', 'PANTRY', 'Tea, coffee, snacks and water', 3, '2026-12-18 06:10:23.097');


--
-- Data for Name: InventoryItem; Type: TABLE DATA; Schema: public; Owner: -
--

INSERT INTO public."InventoryItem" VALUES (1, 1, 'Floor Cleaner', 1, 'Phenyl-based floor cleaner, 1 L', 'Bottles', 12.00, 4.00, 'Housekeeping store', true, '2026-12-18 06:10:49.462', '2026-12-18 06:10:49.462');
INSERT INTO public."InventoryItem" VALUES (2, 1, 'Handwash', 1, 'Liquid handwash refill, 500 ml', 'Bottles', 18.00, 6.00, 'Housekeeping store', true, '2026-12-18 06:10:49.474', '2026-12-18 06:10:49.474');
INSERT INTO public."InventoryItem" VALUES (3, 1, 'Garbage Bags', 1, 'Large black garbage bags (30 per pack)', 'Packets', 25.00, 8.00, 'Housekeeping store', true, '2026-12-18 06:10:49.478', '2026-12-18 06:10:49.478');
INSERT INTO public."InventoryItem" VALUES (4, 1, 'Tissue Paper', 1, '2-ply facial tissue boxes', 'Packets', 6.00, 10.00, 'Housekeeping store', true, '2026-12-18 06:10:49.481', '2026-12-18 06:10:49.481');
INSERT INTO public."InventoryItem" VALUES (5, 1, 'Room Freshener', 1, 'Aerosol room freshener', 'Cans', 8.00, 3.00, 'Housekeeping store', true, '2026-12-18 06:10:49.484', '2026-12-18 06:10:49.484');
INSERT INTO public."InventoryItem" VALUES (6, 1, 'Pens', 2, 'Blue ball pens', 'Pieces', 150.00, 40.00, 'Stationery cabinet', true, '2026-12-18 06:10:49.487', '2026-12-18 06:10:49.487');
INSERT INTO public."InventoryItem" VALUES (7, 1, 'Notebooks', 2, 'A5 ruled notebooks, 160 pages', 'Pieces', 45.00, 15.00, 'Stationery cabinet', true, '2026-12-18 06:10:49.491', '2026-12-18 06:10:49.491');
INSERT INTO public."InventoryItem" VALUES (9, 1, 'Staplers', 2, 'Standard desk stapler', 'Pieces', 10.00, 3.00, 'Stationery cabinet', true, '2026-12-18 06:10:49.496', '2026-12-18 06:10:49.496');
INSERT INTO public."InventoryItem" VALUES (10, 1, 'Markers', 2, 'Whiteboard markers, assorted colours', 'Pieces', 0.00, 10.00, 'Stationery cabinet', true, '2026-12-18 06:10:49.499', '2026-12-18 06:10:49.499');
INSERT INTO public."InventoryItem" VALUES (11, 1, 'Tea', 3, 'Assam CTC tea, 250 g', 'Packets', 14.00, 5.00, 'Pantry shelf', true, '2026-12-18 06:10:49.501', '2026-12-18 06:10:49.501');
INSERT INTO public."InventoryItem" VALUES (12, 1, 'Coffee', 3, 'Instant coffee, 200 g', 'Jars', 6.00, 2.00, 'Pantry shelf', true, '2026-12-18 06:10:49.503', '2026-12-18 06:10:49.503');
INSERT INTO public."InventoryItem" VALUES (13, 1, 'Sugar', 3, 'Refined sugar', 'Kg', 9.50, 3.00, 'Pantry shelf', true, '2026-12-18 06:10:49.507', '2026-12-18 06:10:49.507');
INSERT INTO public."InventoryItem" VALUES (14, 1, 'Milk', 3, 'Toned milk (delivered daily)', 'Litres', 4.00, 5.00, 'Pantry fridge', true, '2026-12-18 06:10:49.51', '2026-12-18 06:10:49.51');
INSERT INTO public."InventoryItem" VALUES (15, 1, 'Biscuits', 3, 'Assorted biscuit packets', 'Packets', 30.00, 10.00, 'Pantry shelf', true, '2026-12-18 06:10:49.512', '2026-12-18 06:10:49.512');
INSERT INTO public."InventoryItem" VALUES (16, 1, 'Drinking Water', 3, '20 L water cans', 'Bottles', 40.00, 12.00, 'Pantry', true, '2026-12-18 06:10:49.515', '2026-12-18 06:10:49.515');
INSERT INTO public."InventoryItem" VALUES (17, 3, 'Floor Cleaner', 1, 'Phenyl-based floor cleaner, 1 L', 'Bottles', 12.00, 4.00, 'Housekeeping store', true, '2026-12-18 06:10:49.568', '2026-12-18 06:10:49.568');
INSERT INTO public."InventoryItem" VALUES (18, 3, 'Handwash', 1, 'Liquid handwash refill, 500 ml', 'Bottles', 18.00, 6.00, 'Housekeeping store', true, '2026-12-18 06:10:49.571', '2026-12-18 06:10:49.571');
INSERT INTO public."InventoryItem" VALUES (19, 3, 'Garbage Bags', 1, 'Large black garbage bags (30 per pack)', 'Packets', 25.00, 8.00, 'Housekeeping store', true, '2026-12-18 06:10:49.574', '2026-12-18 06:10:49.574');
INSERT INTO public."InventoryItem" VALUES (20, 3, 'Tissue Paper', 1, '2-ply facial tissue boxes', 'Packets', 6.00, 10.00, 'Housekeeping store', true, '2026-12-18 06:10:49.576', '2026-12-18 06:10:49.576');
INSERT INTO public."InventoryItem" VALUES (21, 3, 'Room Freshener', 1, 'Aerosol room freshener', 'Cans', 8.00, 3.00, 'Housekeeping store', true, '2026-12-18 06:10:49.579', '2026-12-18 06:10:49.579');
INSERT INTO public."InventoryItem" VALUES (22, 3, 'Pens', 2, 'Blue ball pens', 'Pieces', 150.00, 40.00, 'Stationery cabinet', true, '2026-12-18 06:10:49.581', '2026-12-18 06:10:49.581');
INSERT INTO public."InventoryItem" VALUES (23, 3, 'Notebooks', 2, 'A5 ruled notebooks, 160 pages', 'Pieces', 45.00, 15.00, 'Stationery cabinet', true, '2026-12-18 06:10:49.584', '2026-12-18 06:10:49.584');
INSERT INTO public."InventoryItem" VALUES (24, 3, 'A4 Paper', 2, '75 GSM A4 copier paper (500 sheets)', 'Reams', 20.00, 8.00, 'Printer room', true, '2026-12-18 06:10:49.587', '2026-12-18 06:10:49.587');
INSERT INTO public."InventoryItem" VALUES (25, 3, 'Staplers', 2, 'Standard desk stapler', 'Pieces', 10.00, 3.00, 'Stationery cabinet', true, '2026-12-18 06:10:49.591', '2026-12-18 06:10:49.591');
INSERT INTO public."InventoryItem" VALUES (26, 3, 'Markers', 2, 'Whiteboard markers, assorted colours', 'Pieces', 0.00, 10.00, 'Stationery cabinet', true, '2026-12-18 06:10:49.594', '2026-12-18 06:10:49.594');
INSERT INTO public."InventoryItem" VALUES (27, 3, 'Tea', 3, 'Assam CTC tea, 250 g', 'Packets', 14.00, 5.00, 'Pantry shelf', true, '2026-12-18 06:10:49.597', '2026-12-18 06:10:49.597');
INSERT INTO public."InventoryItem" VALUES (28, 3, 'Coffee', 3, 'Instant coffee, 200 g', 'Jars', 6.00, 2.00, 'Pantry shelf', true, '2026-12-18 06:10:49.602', '2026-12-18 06:10:49.602');
INSERT INTO public."InventoryItem" VALUES (29, 3, 'Sugar', 3, 'Refined sugar', 'Kg', 9.50, 3.00, 'Pantry shelf', true, '2026-12-18 06:10:49.606', '2026-12-18 06:10:49.606');
INSERT INTO public."InventoryItem" VALUES (30, 3, 'Milk', 3, 'Toned milk (delivered daily)', 'Litres', 4.00, 5.00, 'Pantry fridge', true, '2026-12-18 06:10:49.61', '2026-12-18 06:10:49.61');
INSERT INTO public."InventoryItem" VALUES (31, 3, 'Biscuits', 3, 'Assorted biscuit packets', 'Packets', 30.00, 10.00, 'Pantry shelf', true, '2026-12-18 06:10:49.614', '2026-12-18 06:10:49.614');
INSERT INTO public."InventoryItem" VALUES (32, 3, 'Drinking Water', 3, '20 L water cans', 'Bottles', 40.00, 12.00, 'Pantry', true, '2026-12-18 06:10:49.618', '2026-12-18 06:10:49.618');
INSERT INTO public."InventoryItem" VALUES (8, 1, 'A4 Paper', 2, '75 GSM A4 copier paper (500 sheets)', 'Reams', 18.00, 8.00, 'Printer room', true, '2026-12-18 06:10:49.494', '2026-12-18 06:10:49.686');


--
-- Data for Name: InventoryTransaction; Type: TABLE DATA; Schema: public; Owner: -
--

INSERT INTO public."InventoryTransaction" VALUES (1, 1, 1, 1, 'STOCK_IN', 12.00, 12.00, 'Opening stock', '2026-12-18 06:10:49.47');
INSERT INTO public."InventoryTransaction" VALUES (2, 1, 2, 1, 'STOCK_IN', 18.00, 18.00, 'Opening stock', '2026-12-18 06:10:49.476');
INSERT INTO public."InventoryTransaction" VALUES (3, 1, 3, 1, 'STOCK_IN', 25.00, 25.00, 'Opening stock', '2026-12-18 06:10:49.48');
INSERT INTO public."InventoryTransaction" VALUES (4, 1, 4, 1, 'STOCK_IN', 6.00, 6.00, 'Opening stock', '2026-12-18 06:10:49.483');
INSERT INTO public."InventoryTransaction" VALUES (5, 1, 5, 1, 'STOCK_IN', 8.00, 8.00, 'Opening stock', '2026-12-18 06:10:49.486');
INSERT INTO public."InventoryTransaction" VALUES (6, 1, 6, 1, 'STOCK_IN', 150.00, 150.00, 'Opening stock', '2026-12-18 06:10:49.489');
INSERT INTO public."InventoryTransaction" VALUES (7, 1, 7, 1, 'STOCK_IN', 45.00, 45.00, 'Opening stock', '2026-12-18 06:10:49.492');
INSERT INTO public."InventoryTransaction" VALUES (8, 1, 8, 1, 'STOCK_IN', 20.00, 20.00, 'Opening stock', '2026-12-18 06:10:49.495');
INSERT INTO public."InventoryTransaction" VALUES (9, 1, 9, 1, 'STOCK_IN', 10.00, 10.00, 'Opening stock', '2026-12-18 06:10:49.498');
INSERT INTO public."InventoryTransaction" VALUES (10, 1, 11, 1, 'STOCK_IN', 14.00, 14.00, 'Opening stock', '2026-12-18 06:10:49.502');
INSERT INTO public."InventoryTransaction" VALUES (11, 1, 12, 1, 'STOCK_IN', 6.00, 6.00, 'Opening stock', '2026-12-18 06:10:49.504');
INSERT INTO public."InventoryTransaction" VALUES (12, 1, 13, 1, 'STOCK_IN', 9.50, 9.50, 'Opening stock', '2026-12-18 06:10:49.508');
INSERT INTO public."InventoryTransaction" VALUES (13, 1, 14, 1, 'STOCK_IN', 4.00, 4.00, 'Opening stock', '2026-12-18 06:10:49.511');
INSERT INTO public."InventoryTransaction" VALUES (14, 1, 15, 1, 'STOCK_IN', 30.00, 30.00, 'Opening stock', '2026-12-18 06:10:49.514');
INSERT INTO public."InventoryTransaction" VALUES (15, 1, 16, 1, 'STOCK_IN', 40.00, 40.00, 'Opening stock', '2026-12-18 06:10:49.516');
INSERT INTO public."InventoryTransaction" VALUES (16, 3, 17, 4, 'STOCK_IN', 12.00, 12.00, 'Opening stock', '2026-12-18 06:10:49.569');
INSERT INTO public."InventoryTransaction" VALUES (17, 3, 18, 4, 'STOCK_IN', 18.00, 18.00, 'Opening stock', '2026-12-18 06:10:49.572');
INSERT INTO public."InventoryTransaction" VALUES (18, 3, 19, 4, 'STOCK_IN', 25.00, 25.00, 'Opening stock', '2026-12-18 06:10:49.575');
INSERT INTO public."InventoryTransaction" VALUES (19, 3, 20, 4, 'STOCK_IN', 6.00, 6.00, 'Opening stock', '2026-12-18 06:10:49.578');
INSERT INTO public."InventoryTransaction" VALUES (20, 3, 21, 4, 'STOCK_IN', 8.00, 8.00, 'Opening stock', '2026-12-18 06:10:49.581');
INSERT INTO public."InventoryTransaction" VALUES (21, 3, 22, 4, 'STOCK_IN', 150.00, 150.00, 'Opening stock', '2026-12-18 06:10:49.583');
INSERT INTO public."InventoryTransaction" VALUES (22, 3, 23, 4, 'STOCK_IN', 45.00, 45.00, 'Opening stock', '2026-12-18 06:10:49.586');
INSERT INTO public."InventoryTransaction" VALUES (23, 3, 24, 4, 'STOCK_IN', 20.00, 20.00, 'Opening stock', '2026-12-18 06:10:49.59');
INSERT INTO public."InventoryTransaction" VALUES (24, 3, 25, 4, 'STOCK_IN', 10.00, 10.00, 'Opening stock', '2026-12-18 06:10:49.593');
INSERT INTO public."InventoryTransaction" VALUES (25, 3, 27, 4, 'STOCK_IN', 14.00, 14.00, 'Opening stock', '2026-12-18 06:10:49.599');
INSERT INTO public."InventoryTransaction" VALUES (26, 3, 28, 4, 'STOCK_IN', 6.00, 6.00, 'Opening stock', '2026-12-18 06:10:49.604');
INSERT INTO public."InventoryTransaction" VALUES (27, 3, 29, 4, 'STOCK_IN', 9.50, 9.50, 'Opening stock', '2026-12-18 06:10:49.608');
INSERT INTO public."InventoryTransaction" VALUES (28, 3, 30, 4, 'STOCK_IN', 4.00, 4.00, 'Opening stock', '2026-12-18 06:10:49.612');
INSERT INTO public."InventoryTransaction" VALUES (29, 3, 31, 4, 'STOCK_IN', 30.00, 30.00, 'Opening stock', '2026-12-18 06:10:49.616');
INSERT INTO public."InventoryTransaction" VALUES (30, 3, 32, 4, 'STOCK_IN', 40.00, 40.00, 'Opening stock', '2026-12-18 06:10:49.621');
INSERT INTO public."InventoryTransaction" VALUES (31, 1, 8, 6, 'USAGE', 2.00, 18.00, NULL, '2026-12-18 06:10:49.688');


--
-- Data for Name: Notification; Type: TABLE DATA; Schema: public; Owner: -
--

INSERT INTO public."Notification" VALUES (1, 6, 'INFO', 'Hi', 'Welcome', NULL, false, '2026-12-18 06:10:49.714');


--
-- Data for Name: Office; Type: TABLE DATA; Schema: public; Owner: -
--

INSERT INTO public."Office" VALUES (1, 'Pune HQ', 'Pune', 'Baner', true, '2026-12-18 06:10:49.388', '2026-12-18 06:10:49.388');
INSERT INTO public."Office" VALUES (2, 'Pune Annex', 'pune ', NULL, true, '2026-12-18 06:10:49.394', '2026-12-18 06:10:49.394');
INSERT INTO public."Office" VALUES (3, 'Mumbai Office', 'Mumbai', NULL, true, '2026-12-18 06:10:49.395', '2026-12-18 06:10:49.395');
INSERT INTO public."Office" VALUES (4, 'No City Office', NULL, NULL, true, '2026-12-18 06:10:49.398', '2026-12-18 06:10:49.398');


--
-- Data for Name: User; Type: TABLE DATA; Schema: public; Owner: -
--

INSERT INTO public."User" VALUES (1, 1, 'Avinash', 'owner@example.test', '$2b$04$Iju8xlYqfkS/RVjDSPRCN.ngY/8Pkgn4y.cheawcq47EIhpxQBHoC', 'ADMIN', true, 'Administration', '9800000000', true, 0, NULL, '2026-12-18 06:10:49.42', '2026-12-18 06:10:49.42');
INSERT INTO public."User" VALUES (2, 1, 'Second Admin', 'admin2@example.test', '$2b$04$Iju8xlYqfkS/RVjDSPRCN.ngY/8Pkgn4y.cheawcq47EIhpxQBHoC', 'ADMIN', false, NULL, NULL, true, 0, NULL, '2026-12-18 06:10:49.423', '2026-12-18 06:10:49.423');
INSERT INTO public."User" VALUES (3, 2, 'Annex Admin', 'annex@example.test', '$2b$04$Iju8xlYqfkS/RVjDSPRCN.ngY/8Pkgn4y.cheawcq47EIhpxQBHoC', 'ADMIN', false, NULL, NULL, true, 0, NULL, '2026-12-18 06:10:49.426', '2026-12-18 06:10:49.426');
INSERT INTO public."User" VALUES (4, 3, 'Mumbai Admin', 'mumbai@example.test', '$2b$04$Iju8xlYqfkS/RVjDSPRCN.ngY/8Pkgn4y.cheawcq47EIhpxQBHoC', 'ADMIN', false, NULL, NULL, true, 0, NULL, '2026-12-18 06:10:49.427', '2026-12-18 06:10:49.427');
INSERT INTO public."User" VALUES (5, 3, 'Mumbai Admin Two', 'mumbai2@example.test', '$2b$04$Iju8xlYqfkS/RVjDSPRCN.ngY/8Pkgn4y.cheawcq47EIhpxQBHoC', 'ADMIN', false, NULL, NULL, true, 0, NULL, '2026-12-18 06:10:50.429', '2026-12-18 06:10:49.43');
INSERT INTO public."User" VALUES (6, 1, 'Emp 0-0', 'emp00@example.test', '$2b$04$Iju8xlYqfkS/RVjDSPRCN.ngY/8Pkgn4y.cheawcq47EIhpxQBHoC', 'EMPLOYEE', false, 'Ops', '9876543200', true, 0, NULL, '2026-12-18 06:10:49.432', '2026-12-18 06:10:49.432');
INSERT INTO public."User" VALUES (7, 1, 'Emp 0-1', 'emp01@example.test', '$2b$04$Iju8xlYqfkS/RVjDSPRCN.ngY/8Pkgn4y.cheawcq47EIhpxQBHoC', 'EMPLOYEE', false, 'Ops', '9876543201', false, 0, NULL, '2026-12-18 06:10:49.435', '2026-12-18 06:10:49.435');
INSERT INTO public."User" VALUES (8, 2, 'Emp 1-0', 'emp10@example.test', '$2b$04$Iju8xlYqfkS/RVjDSPRCN.ngY/8Pkgn4y.cheawcq47EIhpxQBHoC', 'EMPLOYEE', false, 'Ops', '9876543210', true, 0, NULL, '2026-12-18 06:10:49.438', '2026-12-18 06:10:49.438');
INSERT INTO public."User" VALUES (9, 2, 'Emp 1-1', 'emp11@example.test', '$2b$04$Iju8xlYqfkS/RVjDSPRCN.ngY/8Pkgn4y.cheawcq47EIhpxQBHoC', 'EMPLOYEE', false, 'Ops', '9876543211', false, 0, NULL, '2026-12-18 06:10:49.439', '2026-12-18 06:10:49.439');
INSERT INTO public."User" VALUES (10, 3, 'Emp 2-0', 'emp20@example.test', '$2b$04$Iju8xlYqfkS/RVjDSPRCN.ngY/8Pkgn4y.cheawcq47EIhpxQBHoC', 'EMPLOYEE', false, 'Ops', '9876543220', true, 0, NULL, '2026-12-18 06:10:49.441', '2026-12-18 06:10:49.441');
INSERT INTO public."User" VALUES (11, 3, 'Emp 2-1', 'emp21@example.test', '$2b$04$Iju8xlYqfkS/RVjDSPRCN.ngY/8Pkgn4y.cheawcq47EIhpxQBHoC', 'EMPLOYEE', false, 'Ops', '9876543221', false, 0, NULL, '2026-12-18 06:10:49.449', '2026-12-18 06:10:49.449');
INSERT INTO public."User" VALUES (12, 4, 'Emp 3-0', 'emp30@example.test', '$2b$04$Iju8xlYqfkS/RVjDSPRCN.ngY/8Pkgn4y.cheawcq47EIhpxQBHoC', 'EMPLOYEE', false, 'Ops', '9876543230', true, 0, NULL, '2026-12-18 06:10:49.45', '2026-12-18 06:10:49.45');
INSERT INTO public."User" VALUES (13, 4, 'Emp 3-1', 'emp31@example.test', '$2b$04$Iju8xlYqfkS/RVjDSPRCN.ngY/8Pkgn4y.cheawcq47EIhpxQBHoC', 'EMPLOYEE', false, 'Ops', '9876543231', false, 0, NULL, '2026-12-18 06:10:49.452', '2026-12-18 06:10:49.452');


--
-- Data for Name: _prisma_migrations; Type: TABLE DATA; Schema: public; Owner: -
--

INSERT INTO public._prisma_migrations VALUES ('48742e10-0d3f-4ee4-9d77-ce7b9e808922', 'ae2e9b812bf1dfb720a15eebc757405cccb7578158d4dbf462f87d46dbbdae38', '2026-12-18 06:10:21.984692+00', '20261217074410_init', NULL, NULL, '2026-12-18 06:10:21.863344+00', 1);


--
-- Name: ActivityLog_id_seq; Type: SEQUENCE SET; Schema: public; Owner: -
--

SELECT pg_catalog.setval('public."ActivityLog_id_seq"', 1, true);


--
-- Name: AssetAssignment_id_seq; Type: SEQUENCE SET; Schema: public; Owner: -
--

SELECT pg_catalog.setval('public."AssetAssignment_id_seq"', 1, true);


--
-- Name: AssetCategory_id_seq; Type: SEQUENCE SET; Schema: public; Owner: -
--

SELECT pg_catalog.setval('public."AssetCategory_id_seq"', 12, true);


--
-- Name: AssetEvent_id_seq; Type: SEQUENCE SET; Schema: public; Owner: -
--

SELECT pg_catalog.setval('public."AssetEvent_id_seq"', 37, true);


--
-- Name: Asset_id_seq; Type: SEQUENCE SET; Schema: public; Owner: -
--

SELECT pg_catalog.setval('public."Asset_id_seq"', 36, true);


--
-- Name: BoardroomBooking_id_seq; Type: SEQUENCE SET; Schema: public; Owner: -
--

SELECT pg_catalog.setval('public."BoardroomBooking_id_seq"', 3, true);


--
-- Name: Boardroom_id_seq; Type: SEQUENCE SET; Schema: public; Owner: -
--

SELECT pg_catalog.setval('public."Boardroom_id_seq"', 4, true);


--
-- Name: CarRequest_id_seq; Type: SEQUENCE SET; Schema: public; Owner: -
--

SELECT pg_catalog.setval('public."CarRequest_id_seq"', 1, true);


--
-- Name: Car_id_seq; Type: SEQUENCE SET; Schema: public; Owner: -
--

SELECT pg_catalog.setval('public."Car_id_seq"', 6, true);


--
-- Name: InventoryCategory_id_seq; Type: SEQUENCE SET; Schema: public; Owner: -
--

SELECT pg_catalog.setval('public."InventoryCategory_id_seq"', 3, true);


--
-- Name: InventoryItem_id_seq; Type: SEQUENCE SET; Schema: public; Owner: -
--

SELECT pg_catalog.setval('public."InventoryItem_id_seq"', 32, true);


--
-- Name: InventoryTransaction_id_seq; Type: SEQUENCE SET; Schema: public; Owner: -
--

SELECT pg_catalog.setval('public."InventoryTransaction_id_seq"', 31, true);


--
-- Name: Notification_id_seq; Type: SEQUENCE SET; Schema: public; Owner: -
--

SELECT pg_catalog.setval('public."Notification_id_seq"', 1, true);


--
-- Name: Office_id_seq; Type: SEQUENCE SET; Schema: public; Owner: -
--

SELECT pg_catalog.setval('public."Office_id_seq"', 4, true);


--
-- Name: User_id_seq; Type: SEQUENCE SET; Schema: public; Owner: -
--

SELECT pg_catalog.setval('public."User_id_seq"', 13, true);


--
-- Name: ActivityLog ActivityLog_pkey; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public."ActivityLog"
    ADD CONSTRAINT "ActivityLog_pkey" PRIMARY KEY (id);


--
-- Name: AssetAssignment AssetAssignment_pkey; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public."AssetAssignment"
    ADD CONSTRAINT "AssetAssignment_pkey" PRIMARY KEY (id);


--
-- Name: AssetCategory AssetCategory_pkey; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public."AssetCategory"
    ADD CONSTRAINT "AssetCategory_pkey" PRIMARY KEY (id);


--
-- Name: AssetEvent AssetEvent_pkey; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public."AssetEvent"
    ADD CONSTRAINT "AssetEvent_pkey" PRIMARY KEY (id);


--
-- Name: Asset Asset_pkey; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public."Asset"
    ADD CONSTRAINT "Asset_pkey" PRIMARY KEY (id);


--
-- Name: BoardroomBooking BoardroomBooking_pkey; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public."BoardroomBooking"
    ADD CONSTRAINT "BoardroomBooking_pkey" PRIMARY KEY (id);


--
-- Name: Boardroom Boardroom_pkey; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public."Boardroom"
    ADD CONSTRAINT "Boardroom_pkey" PRIMARY KEY (id);


--
-- Name: CarRequest CarRequest_pkey; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public."CarRequest"
    ADD CONSTRAINT "CarRequest_pkey" PRIMARY KEY (id);


--
-- Name: Car Car_pkey; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public."Car"
    ADD CONSTRAINT "Car_pkey" PRIMARY KEY (id);


--
-- Name: InventoryCategory InventoryCategory_pkey; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public."InventoryCategory"
    ADD CONSTRAINT "InventoryCategory_pkey" PRIMARY KEY (id);


--
-- Name: InventoryItem InventoryItem_pkey; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public."InventoryItem"
    ADD CONSTRAINT "InventoryItem_pkey" PRIMARY KEY (id);


--
-- Name: InventoryTransaction InventoryTransaction_pkey; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public."InventoryTransaction"
    ADD CONSTRAINT "InventoryTransaction_pkey" PRIMARY KEY (id);


--
-- Name: Notification Notification_pkey; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public."Notification"
    ADD CONSTRAINT "Notification_pkey" PRIMARY KEY (id);


--
-- Name: Office Office_pkey; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public."Office"
    ADD CONSTRAINT "Office_pkey" PRIMARY KEY (id);


--
-- Name: User User_pkey; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public."User"
    ADD CONSTRAINT "User_pkey" PRIMARY KEY (id);


--
-- Name: _prisma_migrations _prisma_migrations_pkey; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public._prisma_migrations
    ADD CONSTRAINT _prisma_migrations_pkey PRIMARY KEY (id);


--
-- Name: ActivityLog_entityType_entityId_idx; Type: INDEX; Schema: public; Owner: -
--

CREATE INDEX "ActivityLog_entityType_entityId_idx" ON public."ActivityLog" USING btree ("entityType", "entityId");


--
-- Name: ActivityLog_officeId_createdAt_idx; Type: INDEX; Schema: public; Owner: -
--

CREATE INDEX "ActivityLog_officeId_createdAt_idx" ON public."ActivityLog" USING btree ("officeId", "createdAt");


--
-- Name: ActivityLog_userId_createdAt_idx; Type: INDEX; Schema: public; Owner: -
--

CREATE INDEX "ActivityLog_userId_createdAt_idx" ON public."ActivityLog" USING btree ("userId", "createdAt");


--
-- Name: AssetAssignment_assetId_returnedAt_idx; Type: INDEX; Schema: public; Owner: -
--

CREATE INDEX "AssetAssignment_assetId_returnedAt_idx" ON public."AssetAssignment" USING btree ("assetId", "returnedAt");


--
-- Name: AssetAssignment_userId_returnedAt_idx; Type: INDEX; Schema: public; Owner: -
--

CREATE INDEX "AssetAssignment_userId_returnedAt_idx" ON public."AssetAssignment" USING btree ("userId", "returnedAt");


--
-- Name: AssetCategory_name_key; Type: INDEX; Schema: public; Owner: -
--

CREATE UNIQUE INDEX "AssetCategory_name_key" ON public."AssetCategory" USING btree (name);


--
-- Name: AssetEvent_assetId_createdAt_idx; Type: INDEX; Schema: public; Owner: -
--

CREATE INDEX "AssetEvent_assetId_createdAt_idx" ON public."AssetEvent" USING btree ("assetId", "createdAt");


--
-- Name: AssetEvent_type_createdAt_idx; Type: INDEX; Schema: public; Owner: -
--

CREATE INDEX "AssetEvent_type_createdAt_idx" ON public."AssetEvent" USING btree (type, "createdAt");


--
-- Name: Asset_officeId_assetTag_key; Type: INDEX; Schema: public; Owner: -
--

CREATE UNIQUE INDEX "Asset_officeId_assetTag_key" ON public."Asset" USING btree ("officeId", "assetTag");


--
-- Name: Asset_officeId_categoryId_isActive_idx; Type: INDEX; Schema: public; Owner: -
--

CREATE INDEX "Asset_officeId_categoryId_isActive_idx" ON public."Asset" USING btree ("officeId", "categoryId", "isActive");


--
-- Name: Asset_officeId_status_isActive_idx; Type: INDEX; Schema: public; Owner: -
--

CREATE INDEX "Asset_officeId_status_isActive_idx" ON public."Asset" USING btree ("officeId", status, "isActive");


--
-- Name: BoardroomBooking_boardroomId_date_status_idx; Type: INDEX; Schema: public; Owner: -
--

CREATE INDEX "BoardroomBooking_boardroomId_date_status_idx" ON public."BoardroomBooking" USING btree ("boardroomId", date, status);


--
-- Name: BoardroomBooking_officeId_status_date_idx; Type: INDEX; Schema: public; Owner: -
--

CREATE INDEX "BoardroomBooking_officeId_status_date_idx" ON public."BoardroomBooking" USING btree ("officeId", status, date);


--
-- Name: BoardroomBooking_userId_createdAt_idx; Type: INDEX; Schema: public; Owner: -
--

CREATE INDEX "BoardroomBooking_userId_createdAt_idx" ON public."BoardroomBooking" USING btree ("userId", "createdAt");


--
-- Name: Boardroom_officeId_key; Type: INDEX; Schema: public; Owner: -
--

CREATE UNIQUE INDEX "Boardroom_officeId_key" ON public."Boardroom" USING btree ("officeId");


--
-- Name: CarRequest_carId_date_status_idx; Type: INDEX; Schema: public; Owner: -
--

CREATE INDEX "CarRequest_carId_date_status_idx" ON public."CarRequest" USING btree ("carId", date, status);


--
-- Name: CarRequest_officeId_status_date_idx; Type: INDEX; Schema: public; Owner: -
--

CREATE INDEX "CarRequest_officeId_status_date_idx" ON public."CarRequest" USING btree ("officeId", status, date);


--
-- Name: CarRequest_userId_createdAt_idx; Type: INDEX; Schema: public; Owner: -
--

CREATE INDEX "CarRequest_userId_createdAt_idx" ON public."CarRequest" USING btree ("userId", "createdAt");


--
-- Name: Car_officeId_isActive_idx; Type: INDEX; Schema: public; Owner: -
--

CREATE INDEX "Car_officeId_isActive_idx" ON public."Car" USING btree ("officeId", "isActive");


--
-- Name: Car_officeId_registrationNumber_key; Type: INDEX; Schema: public; Owner: -
--

CREATE UNIQUE INDEX "Car_officeId_registrationNumber_key" ON public."Car" USING btree ("officeId", "registrationNumber");


--
-- Name: InventoryCategory_code_key; Type: INDEX; Schema: public; Owner: -
--

CREATE UNIQUE INDEX "InventoryCategory_code_key" ON public."InventoryCategory" USING btree (code);


--
-- Name: InventoryCategory_name_key; Type: INDEX; Schema: public; Owner: -
--

CREATE UNIQUE INDEX "InventoryCategory_name_key" ON public."InventoryCategory" USING btree (name);


--
-- Name: InventoryItem_officeId_categoryId_isActive_idx; Type: INDEX; Schema: public; Owner: -
--

CREATE INDEX "InventoryItem_officeId_categoryId_isActive_idx" ON public."InventoryItem" USING btree ("officeId", "categoryId", "isActive");


--
-- Name: InventoryItem_officeId_name_idx; Type: INDEX; Schema: public; Owner: -
--

CREATE INDEX "InventoryItem_officeId_name_idx" ON public."InventoryItem" USING btree ("officeId", name);


--
-- Name: InventoryTransaction_itemId_createdAt_idx; Type: INDEX; Schema: public; Owner: -
--

CREATE INDEX "InventoryTransaction_itemId_createdAt_idx" ON public."InventoryTransaction" USING btree ("itemId", "createdAt");


--
-- Name: InventoryTransaction_officeId_type_createdAt_idx; Type: INDEX; Schema: public; Owner: -
--

CREATE INDEX "InventoryTransaction_officeId_type_createdAt_idx" ON public."InventoryTransaction" USING btree ("officeId", type, "createdAt");


--
-- Name: InventoryTransaction_userId_createdAt_idx; Type: INDEX; Schema: public; Owner: -
--

CREATE INDEX "InventoryTransaction_userId_createdAt_idx" ON public."InventoryTransaction" USING btree ("userId", "createdAt");


--
-- Name: Notification_userId_isRead_createdAt_idx; Type: INDEX; Schema: public; Owner: -
--

CREATE INDEX "Notification_userId_isRead_createdAt_idx" ON public."Notification" USING btree ("userId", "isRead", "createdAt");


--
-- Name: Office_name_key; Type: INDEX; Schema: public; Owner: -
--

CREATE UNIQUE INDEX "Office_name_key" ON public."Office" USING btree (name);


--
-- Name: User_email_key; Type: INDEX; Schema: public; Owner: -
--

CREATE UNIQUE INDEX "User_email_key" ON public."User" USING btree (email);


--
-- Name: User_officeId_role_isActive_idx; Type: INDEX; Schema: public; Owner: -
--

CREATE INDEX "User_officeId_role_isActive_idx" ON public."User" USING btree ("officeId", role, "isActive");


--
-- Name: ActivityLog ActivityLog_officeId_fkey; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public."ActivityLog"
    ADD CONSTRAINT "ActivityLog_officeId_fkey" FOREIGN KEY ("officeId") REFERENCES public."Office"(id) ON UPDATE CASCADE ON DELETE SET NULL;


--
-- Name: ActivityLog ActivityLog_userId_fkey; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public."ActivityLog"
    ADD CONSTRAINT "ActivityLog_userId_fkey" FOREIGN KEY ("userId") REFERENCES public."User"(id) ON UPDATE CASCADE ON DELETE SET NULL;


--
-- Name: AssetAssignment AssetAssignment_assetId_fkey; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public."AssetAssignment"
    ADD CONSTRAINT "AssetAssignment_assetId_fkey" FOREIGN KEY ("assetId") REFERENCES public."Asset"(id) ON UPDATE CASCADE ON DELETE RESTRICT;


--
-- Name: AssetAssignment AssetAssignment_assignedById_fkey; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public."AssetAssignment"
    ADD CONSTRAINT "AssetAssignment_assignedById_fkey" FOREIGN KEY ("assignedById") REFERENCES public."User"(id) ON UPDATE CASCADE ON DELETE RESTRICT;


--
-- Name: AssetAssignment AssetAssignment_userId_fkey; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public."AssetAssignment"
    ADD CONSTRAINT "AssetAssignment_userId_fkey" FOREIGN KEY ("userId") REFERENCES public."User"(id) ON UPDATE CASCADE ON DELETE RESTRICT;


--
-- Name: AssetEvent AssetEvent_assetId_fkey; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public."AssetEvent"
    ADD CONSTRAINT "AssetEvent_assetId_fkey" FOREIGN KEY ("assetId") REFERENCES public."Asset"(id) ON UPDATE CASCADE ON DELETE RESTRICT;


--
-- Name: AssetEvent AssetEvent_userId_fkey; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public."AssetEvent"
    ADD CONSTRAINT "AssetEvent_userId_fkey" FOREIGN KEY ("userId") REFERENCES public."User"(id) ON UPDATE CASCADE ON DELETE RESTRICT;


--
-- Name: Asset Asset_categoryId_fkey; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public."Asset"
    ADD CONSTRAINT "Asset_categoryId_fkey" FOREIGN KEY ("categoryId") REFERENCES public."AssetCategory"(id) ON UPDATE CASCADE ON DELETE RESTRICT;


--
-- Name: Asset Asset_officeId_fkey; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public."Asset"
    ADD CONSTRAINT "Asset_officeId_fkey" FOREIGN KEY ("officeId") REFERENCES public."Office"(id) ON UPDATE CASCADE ON DELETE RESTRICT;


--
-- Name: BoardroomBooking BoardroomBooking_boardroomId_fkey; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public."BoardroomBooking"
    ADD CONSTRAINT "BoardroomBooking_boardroomId_fkey" FOREIGN KEY ("boardroomId") REFERENCES public."Boardroom"(id) ON UPDATE CASCADE ON DELETE RESTRICT;


--
-- Name: BoardroomBooking BoardroomBooking_officeId_fkey; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public."BoardroomBooking"
    ADD CONSTRAINT "BoardroomBooking_officeId_fkey" FOREIGN KEY ("officeId") REFERENCES public."Office"(id) ON UPDATE CASCADE ON DELETE RESTRICT;


--
-- Name: BoardroomBooking BoardroomBooking_reviewedById_fkey; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public."BoardroomBooking"
    ADD CONSTRAINT "BoardroomBooking_reviewedById_fkey" FOREIGN KEY ("reviewedById") REFERENCES public."User"(id) ON UPDATE CASCADE ON DELETE SET NULL;


--
-- Name: BoardroomBooking BoardroomBooking_userId_fkey; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public."BoardroomBooking"
    ADD CONSTRAINT "BoardroomBooking_userId_fkey" FOREIGN KEY ("userId") REFERENCES public."User"(id) ON UPDATE CASCADE ON DELETE RESTRICT;


--
-- Name: Boardroom Boardroom_officeId_fkey; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public."Boardroom"
    ADD CONSTRAINT "Boardroom_officeId_fkey" FOREIGN KEY ("officeId") REFERENCES public."Office"(id) ON UPDATE CASCADE ON DELETE RESTRICT;


--
-- Name: CarRequest CarRequest_assignedById_fkey; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public."CarRequest"
    ADD CONSTRAINT "CarRequest_assignedById_fkey" FOREIGN KEY ("assignedById") REFERENCES public."User"(id) ON UPDATE CASCADE ON DELETE SET NULL;


--
-- Name: CarRequest CarRequest_carId_fkey; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public."CarRequest"
    ADD CONSTRAINT "CarRequest_carId_fkey" FOREIGN KEY ("carId") REFERENCES public."Car"(id) ON UPDATE CASCADE ON DELETE SET NULL;


--
-- Name: CarRequest CarRequest_officeId_fkey; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public."CarRequest"
    ADD CONSTRAINT "CarRequest_officeId_fkey" FOREIGN KEY ("officeId") REFERENCES public."Office"(id) ON UPDATE CASCADE ON DELETE RESTRICT;


--
-- Name: CarRequest CarRequest_userId_fkey; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public."CarRequest"
    ADD CONSTRAINT "CarRequest_userId_fkey" FOREIGN KEY ("userId") REFERENCES public."User"(id) ON UPDATE CASCADE ON DELETE RESTRICT;


--
-- Name: Car Car_officeId_fkey; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public."Car"
    ADD CONSTRAINT "Car_officeId_fkey" FOREIGN KEY ("officeId") REFERENCES public."Office"(id) ON UPDATE CASCADE ON DELETE RESTRICT;


--
-- Name: InventoryItem InventoryItem_categoryId_fkey; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public."InventoryItem"
    ADD CONSTRAINT "InventoryItem_categoryId_fkey" FOREIGN KEY ("categoryId") REFERENCES public."InventoryCategory"(id) ON UPDATE CASCADE ON DELETE RESTRICT;


--
-- Name: InventoryItem InventoryItem_officeId_fkey; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public."InventoryItem"
    ADD CONSTRAINT "InventoryItem_officeId_fkey" FOREIGN KEY ("officeId") REFERENCES public."Office"(id) ON UPDATE CASCADE ON DELETE RESTRICT;


--
-- Name: InventoryTransaction InventoryTransaction_itemId_fkey; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public."InventoryTransaction"
    ADD CONSTRAINT "InventoryTransaction_itemId_fkey" FOREIGN KEY ("itemId") REFERENCES public."InventoryItem"(id) ON UPDATE CASCADE ON DELETE RESTRICT;


--
-- Name: InventoryTransaction InventoryTransaction_officeId_fkey; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public."InventoryTransaction"
    ADD CONSTRAINT "InventoryTransaction_officeId_fkey" FOREIGN KEY ("officeId") REFERENCES public."Office"(id) ON UPDATE CASCADE ON DELETE RESTRICT;


--
-- Name: InventoryTransaction InventoryTransaction_userId_fkey; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public."InventoryTransaction"
    ADD CONSTRAINT "InventoryTransaction_userId_fkey" FOREIGN KEY ("userId") REFERENCES public."User"(id) ON UPDATE CASCADE ON DELETE RESTRICT;


--
-- Name: Notification Notification_userId_fkey; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public."Notification"
    ADD CONSTRAINT "Notification_userId_fkey" FOREIGN KEY ("userId") REFERENCES public."User"(id) ON UPDATE CASCADE ON DELETE RESTRICT;


--
-- Name: User User_officeId_fkey; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public."User"
    ADD CONSTRAINT "User_officeId_fkey" FOREIGN KEY ("officeId") REFERENCES public."Office"(id) ON UPDATE CASCADE ON DELETE RESTRICT;


--
-- PostgreSQL database dump complete
--


