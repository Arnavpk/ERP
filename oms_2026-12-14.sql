-- MySQL dump 10.13  Distrib 9.6.0, for macos26.4 (arm64)
--
-- Host: localhost    Database: office_management
-- ------------------------------------------------------
-- Server version	9.4.0

/*!40101 SET @OLD_CHARACTER_SET_CLIENT=@@CHARACTER_SET_CLIENT */;
/*!40101 SET @OLD_CHARACTER_SET_RESULTS=@@CHARACTER_SET_RESULTS */;
/*!40101 SET @OLD_COLLATION_CONNECTION=@@COLLATION_CONNECTION */;
/*!50503 SET NAMES utf8mb4 */;
/*!40103 SET @OLD_TIME_ZONE=@@TIME_ZONE */;
/*!40103 SET TIME_ZONE='+00:00' */;
/*!40014 SET @OLD_UNIQUE_CHECKS=@@UNIQUE_CHECKS, UNIQUE_CHECKS=0 */;
/*!40014 SET @OLD_FOREIGN_KEY_CHECKS=@@FOREIGN_KEY_CHECKS, FOREIGN_KEY_CHECKS=0 */;
/*!40101 SET @OLD_SQL_MODE=@@SQL_MODE, SQL_MODE='NO_AUTO_VALUE_ON_ZERO' */;
/*!40111 SET @OLD_SQL_NOTES=@@SQL_NOTES, SQL_NOTES=0 */;

--
-- Table structure for table `_prisma_migrations`
--

DROP TABLE IF EXISTS `_prisma_migrations`;
/*!40101 SET @saved_cs_client     = @@character_set_client */;
/*!50503 SET character_set_client = utf8mb4 */;
CREATE TABLE `_prisma_migrations` (
  `id` varchar(36) COLLATE utf8mb4_unicode_ci NOT NULL,
  `checksum` varchar(64) COLLATE utf8mb4_unicode_ci NOT NULL,
  `finished_at` datetime(3) DEFAULT NULL,
  `migration_name` varchar(255) COLLATE utf8mb4_unicode_ci NOT NULL,
  `logs` text COLLATE utf8mb4_unicode_ci,
  `rolled_back_at` datetime(3) DEFAULT NULL,
  `started_at` datetime(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
  `applied_steps_count` int unsigned NOT NULL DEFAULT '0',
  PRIMARY KEY (`id`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;
/*!40101 SET character_set_client = @saved_cs_client */;

--
-- Dumping data for table `_prisma_migrations`
--

LOCK TABLES `_prisma_migrations` WRITE;
/*!40000 ALTER TABLE `_prisma_migrations` DISABLE KEYS */;
INSERT INTO `_prisma_migrations` VALUES ('9f3ba6fb-9229-49bc-a707-ff6eaa186e68','c0248edffd62dcfcf357ad07731f3790831f24a1c6fd9fc57640d37a8b29877f','2026-12-11 12:42:47.096','20261211124246_init',NULL,NULL,'2026-12-11 12:42:46.966',1);
/*!40000 ALTER TABLE `_prisma_migrations` ENABLE KEYS */;
UNLOCK TABLES;

--
-- Table structure for table `ActivityLog`
--

DROP TABLE IF EXISTS `ActivityLog`;
/*!40101 SET @saved_cs_client     = @@character_set_client */;
/*!50503 SET character_set_client = utf8mb4 */;
CREATE TABLE `ActivityLog` (
  `id` int NOT NULL AUTO_INCREMENT,
  `userId` int DEFAULT NULL,
  `action` varchar(50) COLLATE utf8mb4_unicode_ci NOT NULL,
  `entityType` varchar(50) COLLATE utf8mb4_unicode_ci NOT NULL,
  `entityId` int DEFAULT NULL,
  `description` varchar(500) COLLATE utf8mb4_unicode_ci NOT NULL,
  `createdAt` datetime(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
  PRIMARY KEY (`id`),
  KEY `ActivityLog_createdAt_idx` (`createdAt`),
  KEY `ActivityLog_entityType_entityId_idx` (`entityType`,`entityId`),
  KEY `ActivityLog_userId_createdAt_idx` (`userId`,`createdAt`),
  CONSTRAINT `ActivityLog_userId_fkey` FOREIGN KEY (`userId`) REFERENCES `User` (`id`) ON DELETE SET NULL ON UPDATE CASCADE
) ENGINE=InnoDB AUTO_INCREMENT=12 DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;
/*!40101 SET character_set_client = @saved_cs_client */;

--
-- Dumping data for table `ActivityLog`
--

LOCK TABLES `ActivityLog` WRITE;
/*!40000 ALTER TABLE `ActivityLog` DISABLE KEYS */;
INSERT INTO `ActivityLog` VALUES (1,1,'SETUP','User',1,'Super Admin account created for Avinash with sample data','2026-12-11 12:50:07.866'),(2,1,'EMPLOYEE_CREATED','User',2,'Added employee Arnav Kulkarni (arnavpk@gmail.com)','2026-12-11 12:52:23.015'),(3,2,'LOGIN','User',2,'Arnav Kulkarni signed in','2026-12-11 12:52:35.596'),(4,1,'LOGIN','User',1,'Avinash signed in','2026-12-11 12:54:15.162'),(5,2,'LOGIN','User',2,'Arnav Kulkarni signed in','2026-12-11 12:55:25.176'),(6,1,'LOGIN','User',1,'Avinash signed in','2026-12-11 12:56:20.603'),(7,2,'LOGIN','User',2,'Arnav Kulkarni signed in','2026-12-11 12:56:46.207'),(8,2,'BOOKING_REQUESTED','BoardroomBooking',1,'Arnav Kulkarni requested the boardroom for 14 Dec 2026, 10:00 AM – 12:00 PM','2026-12-11 12:57:06.949'),(9,1,'LOGIN','User',1,'Avinash signed in','2026-12-11 12:57:29.572'),(10,1,'BOOKING_APPROVED','BoardroomBooking',1,'Approved Arnav Kulkarni\'s booking \"xyz\" for 14 Dec 2026, 10:00 AM – 12:00 PM','2026-12-11 13:04:55.486'),(11,1,'LOGIN','User',1,'Avinash signed in','2026-12-14 04:17:14.988');
/*!40000 ALTER TABLE `ActivityLog` ENABLE KEYS */;
UNLOCK TABLES;

--
-- Table structure for table `Asset`
--

DROP TABLE IF EXISTS `Asset`;
/*!40101 SET @saved_cs_client     = @@character_set_client */;
/*!50503 SET character_set_client = utf8mb4 */;
CREATE TABLE `Asset` (
  `id` int NOT NULL AUTO_INCREMENT,
  `name` varchar(150) COLLATE utf8mb4_unicode_ci NOT NULL,
  `categoryId` int NOT NULL,
  `assetTag` varchar(50) COLLATE utf8mb4_unicode_ci NOT NULL,
  `brandModel` varchar(150) COLLATE utf8mb4_unicode_ci DEFAULT NULL,
  `serialNumber` varchar(100) COLLATE utf8mb4_unicode_ci DEFAULT NULL,
  `purchaseDate` date DEFAULT NULL,
  `location` varchar(150) COLLATE utf8mb4_unicode_ci DEFAULT NULL,
  `condition` enum('GOOD','DAMAGED','UNDER_MAINTENANCE') COLLATE utf8mb4_unicode_ci NOT NULL DEFAULT 'GOOD',
  `status` enum('AVAILABLE','ASSIGNED','UNDER_MAINTENANCE','RETIRED') COLLATE utf8mb4_unicode_ci NOT NULL DEFAULT 'AVAILABLE',
  `remarks` text COLLATE utf8mb4_unicode_ci,
  `isActive` tinyint(1) NOT NULL DEFAULT '1',
  `createdAt` datetime(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
  `updatedAt` datetime(3) NOT NULL,
  PRIMARY KEY (`id`),
  UNIQUE KEY `Asset_assetTag_key` (`assetTag`),
  KEY `Asset_categoryId_isActive_idx` (`categoryId`,`isActive`),
  KEY `Asset_status_isActive_idx` (`status`,`isActive`),
  CONSTRAINT `Asset_categoryId_fkey` FOREIGN KEY (`categoryId`) REFERENCES `AssetCategory` (`id`) ON DELETE RESTRICT ON UPDATE CASCADE
) ENGINE=InnoDB AUTO_INCREMENT=19 DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;
/*!40101 SET character_set_client = @saved_cs_client */;

--
-- Dumping data for table `Asset`
--

LOCK TABLES `Asset` WRITE;
/*!40000 ALTER TABLE `Asset` DISABLE KEYS */;
INSERT INTO `Asset` VALUES (1,'Conference Table',1,'FUR-001','Godrej Interio',NULL,NULL,'Boardroom','GOOD','AVAILABLE',NULL,1,'2026-12-11 12:50:07.830','2026-12-11 12:50:07.830'),(2,'Reception Desk',1,'FUR-002','Featherlite',NULL,NULL,'Reception','GOOD','AVAILABLE',NULL,1,'2026-12-11 12:50:07.834','2026-12-11 12:50:07.834'),(3,'Ergonomic Chair',2,'FUR-101','Featherlite Optima',NULL,NULL,'Workstation Bay A','GOOD','AVAILABLE',NULL,1,'2026-12-11 12:50:07.836','2026-12-11 12:50:07.836'),(4,'Ergonomic Chair',2,'FUR-102','Featherlite Optima',NULL,NULL,'Workstation Bay A','GOOD','AVAILABLE',NULL,1,'2026-12-11 12:50:07.837','2026-12-11 12:50:07.837'),(5,'Main Door Key',3,'KEY-001',NULL,NULL,NULL,'Admin drawer','GOOD','AVAILABLE',NULL,1,'2026-12-11 12:50:07.839','2026-12-11 12:50:07.839'),(6,'Server Room Key',3,'KEY-002',NULL,NULL,NULL,'Admin drawer','GOOD','AVAILABLE',NULL,1,'2026-12-11 12:50:07.841','2026-12-11 12:50:07.841'),(7,'LED Panel Light',4,'LGT-001','Philips 36W',NULL,NULL,'Boardroom ceiling','GOOD','AVAILABLE',NULL,1,'2026-12-11 12:50:07.843','2026-12-11 12:50:07.843'),(8,'LED Panel Light',4,'LGT-002','Philips 36W',NULL,NULL,'Pantry ceiling','DAMAGED','UNDER_MAINTENANCE',NULL,1,'2026-12-11 12:50:07.845','2026-12-11 12:50:07.845'),(9,'Laptop',6,'IT-LAP-001','Dell Latitude 5440','DL5440X91',NULL,'IT store','GOOD','AVAILABLE',NULL,1,'2026-12-11 12:50:07.847','2026-12-11 12:50:07.847'),(10,'Laptop',6,'IT-LAP-002','Lenovo ThinkPad E14','LTPE14K22',NULL,'IT store','GOOD','AVAILABLE',NULL,1,'2026-12-11 12:50:07.849','2026-12-11 12:50:07.849'),(11,'Laptop',6,'IT-LAP-003','HP ProBook 440 G10','HPPB44077',NULL,'IT store','GOOD','AVAILABLE',NULL,1,'2026-12-11 12:50:07.850','2026-12-11 12:50:07.850'),(12,'Desktop',7,'IT-DSK-001','HP ProDesk 400 G9','HPD400G9A',NULL,'Accounts','GOOD','AVAILABLE',NULL,1,'2026-12-11 12:50:07.852','2026-12-11 12:50:07.852'),(13,'Monitor 24\"',8,'IT-MON-001','Dell P2422H','DP2422H771',NULL,'IT store','GOOD','AVAILABLE',NULL,1,'2026-12-11 12:50:07.854','2026-12-11 12:50:07.854'),(14,'Monitor 24\"',8,'IT-MON-002','LG 24MP60G','LG24MP883',NULL,'IT store','GOOD','AVAILABLE',NULL,1,'2026-12-11 12:50:07.855','2026-12-11 12:50:07.855'),(15,'Wireless Keyboard',9,'IT-KBD-001','Logitech K270',NULL,NULL,'IT store','GOOD','AVAILABLE',NULL,1,'2026-12-11 12:50:07.857','2026-12-11 12:50:07.857'),(16,'Wireless Mouse',10,'IT-MSE-001','Logitech M235',NULL,NULL,'IT store','GOOD','AVAILABLE',NULL,1,'2026-12-11 12:50:07.860','2026-12-11 12:50:07.860'),(17,'Laser Printer',11,'IT-PRN-001','HP LaserJet Pro M126nw','HPLJ126Q2',NULL,'Printer room','GOOD','AVAILABLE',NULL,1,'2026-12-11 12:50:07.862','2026-12-11 12:50:07.862'),(18,'Projector',12,'IT-OTH-001','Epson EB-X51','EPX51P009',NULL,'Boardroom','GOOD','AVAILABLE',NULL,1,'2026-12-11 12:50:07.864','2026-12-11 12:50:07.864');
/*!40000 ALTER TABLE `Asset` ENABLE KEYS */;
UNLOCK TABLES;

--
-- Table structure for table `AssetAssignment`
--

DROP TABLE IF EXISTS `AssetAssignment`;
/*!40101 SET @saved_cs_client     = @@character_set_client */;
/*!50503 SET character_set_client = utf8mb4 */;
CREATE TABLE `AssetAssignment` (
  `id` int NOT NULL AUTO_INCREMENT,
  `assetId` int NOT NULL,
  `userId` int NOT NULL,
  `assignedById` int NOT NULL,
  `assignedAt` date NOT NULL,
  `expectedReturnDate` date DEFAULT NULL,
  `returnedAt` date DEFAULT NULL,
  `conditionAtAssignment` enum('GOOD','DAMAGED','UNDER_MAINTENANCE') COLLATE utf8mb4_unicode_ci NOT NULL,
  `conditionAtReturn` enum('GOOD','DAMAGED','UNDER_MAINTENANCE') COLLATE utf8mb4_unicode_ci DEFAULT NULL,
  `notes` varchar(500) COLLATE utf8mb4_unicode_ci DEFAULT NULL,
  `returnNotes` varchar(500) COLLATE utf8mb4_unicode_ci DEFAULT NULL,
  `createdAt` datetime(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
  `updatedAt` datetime(3) NOT NULL,
  PRIMARY KEY (`id`),
  KEY `AssetAssignment_assetId_returnedAt_idx` (`assetId`,`returnedAt`),
  KEY `AssetAssignment_userId_returnedAt_idx` (`userId`,`returnedAt`),
  KEY `AssetAssignment_assignedById_fkey` (`assignedById`),
  CONSTRAINT `AssetAssignment_assetId_fkey` FOREIGN KEY (`assetId`) REFERENCES `Asset` (`id`) ON DELETE RESTRICT ON UPDATE CASCADE,
  CONSTRAINT `AssetAssignment_assignedById_fkey` FOREIGN KEY (`assignedById`) REFERENCES `User` (`id`) ON DELETE RESTRICT ON UPDATE CASCADE,
  CONSTRAINT `AssetAssignment_userId_fkey` FOREIGN KEY (`userId`) REFERENCES `User` (`id`) ON DELETE RESTRICT ON UPDATE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;
/*!40101 SET character_set_client = @saved_cs_client */;

--
-- Dumping data for table `AssetAssignment`
--

LOCK TABLES `AssetAssignment` WRITE;
/*!40000 ALTER TABLE `AssetAssignment` DISABLE KEYS */;
/*!40000 ALTER TABLE `AssetAssignment` ENABLE KEYS */;
UNLOCK TABLES;

--
-- Table structure for table `AssetCategory`
--

DROP TABLE IF EXISTS `AssetCategory`;
/*!40101 SET @saved_cs_client     = @@character_set_client */;
/*!50503 SET character_set_client = utf8mb4 */;
CREATE TABLE `AssetCategory` (
  `id` int NOT NULL AUTO_INCREMENT,
  `name` varchar(100) COLLATE utf8mb4_unicode_ci NOT NULL,
  `group` enum('GENERAL','IT') COLLATE utf8mb4_unicode_ci NOT NULL,
  `assignable` tinyint(1) NOT NULL DEFAULT '1',
  `sortOrder` int NOT NULL DEFAULT '0',
  `createdAt` datetime(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
  PRIMARY KEY (`id`),
  UNIQUE KEY `AssetCategory_name_key` (`name`)
) ENGINE=InnoDB AUTO_INCREMENT=13 DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;
/*!40101 SET character_set_client = @saved_cs_client */;

--
-- Dumping data for table `AssetCategory`
--

LOCK TABLES `AssetCategory` WRITE;
/*!40000 ALTER TABLE `AssetCategory` DISABLE KEYS */;
INSERT INTO `AssetCategory` VALUES (1,'Fixed Furniture','GENERAL',0,1,'2026-12-11 12:43:24.715'),(2,'Movable Furniture','GENERAL',1,2,'2026-12-11 12:43:24.717'),(3,'Keys','GENERAL',1,3,'2026-12-11 12:43:24.718'),(4,'Lights','GENERAL',0,4,'2026-12-11 12:43:24.720'),(5,'Other Office Assets','GENERAL',1,5,'2026-12-11 12:43:24.722'),(6,'Laptop','IT',1,10,'2026-12-11 12:43:24.724'),(7,'Desktop','IT',1,11,'2026-12-11 12:43:24.726'),(8,'Monitor','IT',1,12,'2026-12-11 12:43:24.727'),(9,'Keyboard','IT',1,13,'2026-12-11 12:43:24.729'),(10,'Mouse','IT',1,14,'2026-12-11 12:43:24.730'),(11,'Printer','IT',1,15,'2026-12-11 12:43:24.732'),(12,'Other IT Equipment','IT',1,16,'2026-12-11 12:43:24.733');
/*!40000 ALTER TABLE `AssetCategory` ENABLE KEYS */;
UNLOCK TABLES;

--
-- Table structure for table `AssetEvent`
--

DROP TABLE IF EXISTS `AssetEvent`;
/*!40101 SET @saved_cs_client     = @@character_set_client */;
/*!50503 SET character_set_client = utf8mb4 */;
CREATE TABLE `AssetEvent` (
  `id` int NOT NULL AUTO_INCREMENT,
  `assetId` int NOT NULL,
  `userId` int NOT NULL,
  `type` enum('CREATED','UPDATED','ASSIGNED','RETURNED','CONDITION_CHANGED','STATUS_CHANGED','ARCHIVED','RESTORED') COLLATE utf8mb4_unicode_ci NOT NULL,
  `fromValue` varchar(50) COLLATE utf8mb4_unicode_ci DEFAULT NULL,
  `toValue` varchar(50) COLLATE utf8mb4_unicode_ci DEFAULT NULL,
  `description` varchar(500) COLLATE utf8mb4_unicode_ci NOT NULL,
  `createdAt` datetime(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
  PRIMARY KEY (`id`),
  KEY `AssetEvent_assetId_createdAt_idx` (`assetId`,`createdAt`),
  KEY `AssetEvent_type_createdAt_idx` (`type`,`createdAt`),
  KEY `AssetEvent_userId_fkey` (`userId`),
  CONSTRAINT `AssetEvent_assetId_fkey` FOREIGN KEY (`assetId`) REFERENCES `Asset` (`id`) ON DELETE RESTRICT ON UPDATE CASCADE,
  CONSTRAINT `AssetEvent_userId_fkey` FOREIGN KEY (`userId`) REFERENCES `User` (`id`) ON DELETE RESTRICT ON UPDATE CASCADE
) ENGINE=InnoDB AUTO_INCREMENT=19 DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;
/*!40101 SET character_set_client = @saved_cs_client */;

--
-- Dumping data for table `AssetEvent`
--

LOCK TABLES `AssetEvent` WRITE;
/*!40000 ALTER TABLE `AssetEvent` DISABLE KEYS */;
INSERT INTO `AssetEvent` VALUES (1,1,1,'CREATED',NULL,NULL,'Asset FUR-001 registered','2026-12-11 12:50:07.832'),(2,2,1,'CREATED',NULL,NULL,'Asset FUR-002 registered','2026-12-11 12:50:07.835'),(3,3,1,'CREATED',NULL,NULL,'Asset FUR-101 registered','2026-12-11 12:50:07.836'),(4,4,1,'CREATED',NULL,NULL,'Asset FUR-102 registered','2026-12-11 12:50:07.838'),(5,5,1,'CREATED',NULL,NULL,'Asset KEY-001 registered','2026-12-11 12:50:07.840'),(6,6,1,'CREATED',NULL,NULL,'Asset KEY-002 registered','2026-12-11 12:50:07.842'),(7,7,1,'CREATED',NULL,NULL,'Asset LGT-001 registered','2026-12-11 12:50:07.843'),(8,8,1,'CREATED',NULL,NULL,'Asset LGT-002 registered','2026-12-11 12:50:07.846'),(9,9,1,'CREATED',NULL,NULL,'Asset IT-LAP-001 registered','2026-12-11 12:50:07.848'),(10,10,1,'CREATED',NULL,NULL,'Asset IT-LAP-002 registered','2026-12-11 12:50:07.849'),(11,11,1,'CREATED',NULL,NULL,'Asset IT-LAP-003 registered','2026-12-11 12:50:07.851'),(12,12,1,'CREATED',NULL,NULL,'Asset IT-DSK-001 registered','2026-12-11 12:50:07.853'),(13,13,1,'CREATED',NULL,NULL,'Asset IT-MON-001 registered','2026-12-11 12:50:07.855'),(14,14,1,'CREATED',NULL,NULL,'Asset IT-MON-002 registered','2026-12-11 12:50:07.856'),(15,15,1,'CREATED',NULL,NULL,'Asset IT-KBD-001 registered','2026-12-11 12:50:07.858'),(16,16,1,'CREATED',NULL,NULL,'Asset IT-MSE-001 registered','2026-12-11 12:50:07.862'),(17,17,1,'CREATED',NULL,NULL,'Asset IT-PRN-001 registered','2026-12-11 12:50:07.863'),(18,18,1,'CREATED',NULL,NULL,'Asset IT-OTH-001 registered','2026-12-11 12:50:07.865');
/*!40000 ALTER TABLE `AssetEvent` ENABLE KEYS */;
UNLOCK TABLES;

--
-- Table structure for table `Boardroom`
--

DROP TABLE IF EXISTS `Boardroom`;
/*!40101 SET @saved_cs_client     = @@character_set_client */;
/*!50503 SET character_set_client = utf8mb4 */;
CREATE TABLE `Boardroom` (
  `id` int NOT NULL AUTO_INCREMENT,
  `name` varchar(100) COLLATE utf8mb4_unicode_ci NOT NULL,
  `location` varchar(150) COLLATE utf8mb4_unicode_ci DEFAULT NULL,
  `capacity` int NOT NULL DEFAULT '10',
  `openMinute` int NOT NULL DEFAULT '540',
  `closeMinute` int NOT NULL DEFAULT '1140',
  `workingDays` varchar(20) COLLATE utf8mb4_unicode_ci NOT NULL DEFAULT '1,2,3,4,5,6',
  `isActive` tinyint(1) NOT NULL DEFAULT '1',
  `notice` varchar(255) COLLATE utf8mb4_unicode_ci DEFAULT NULL,
  `createdAt` datetime(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
  `updatedAt` datetime(3) NOT NULL,
  PRIMARY KEY (`id`)
) ENGINE=InnoDB AUTO_INCREMENT=2 DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;
/*!40101 SET character_set_client = @saved_cs_client */;

--
-- Dumping data for table `Boardroom`
--

LOCK TABLES `Boardroom` WRITE;
/*!40000 ALTER TABLE `Boardroom` DISABLE KEYS */;
INSERT INTO `Boardroom` VALUES (1,'Main Boardroom','1st Floor',12,540,1140,'1,2,3,4,5,6',1,NULL,'2026-12-11 12:43:24.737','2026-12-11 12:43:24.737');
/*!40000 ALTER TABLE `Boardroom` ENABLE KEYS */;
UNLOCK TABLES;

--
-- Table structure for table `BoardroomBooking`
--

DROP TABLE IF EXISTS `BoardroomBooking`;
/*!40101 SET @saved_cs_client     = @@character_set_client */;
/*!50503 SET character_set_client = utf8mb4 */;
CREATE TABLE `BoardroomBooking` (
  `id` int NOT NULL AUTO_INCREMENT,
  `boardroomId` int NOT NULL,
  `userId` int NOT NULL,
  `type` enum('MEETING','BLOCKED') COLLATE utf8mb4_unicode_ci NOT NULL DEFAULT 'MEETING',
  `title` varchar(150) COLLATE utf8mb4_unicode_ci NOT NULL,
  `notes` varchar(500) COLLATE utf8mb4_unicode_ci DEFAULT NULL,
  `attendees` int NOT NULL DEFAULT '1',
  `date` date NOT NULL,
  `startMinute` int NOT NULL,
  `endMinute` int NOT NULL,
  `status` enum('PENDING','APPROVED','REJECTED','CANCELLED') COLLATE utf8mb4_unicode_ci NOT NULL DEFAULT 'PENDING',
  `rejectionReason` varchar(255) COLLATE utf8mb4_unicode_ci DEFAULT NULL,
  `cancellationReason` varchar(255) COLLATE utf8mb4_unicode_ci DEFAULT NULL,
  `reviewedById` int DEFAULT NULL,
  `reviewedAt` datetime(3) DEFAULT NULL,
  `createdAt` datetime(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
  `updatedAt` datetime(3) NOT NULL,
  PRIMARY KEY (`id`),
  KEY `BoardroomBooking_boardroomId_date_status_idx` (`boardroomId`,`date`,`status`),
  KEY `BoardroomBooking_userId_createdAt_idx` (`userId`,`createdAt`),
  KEY `BoardroomBooking_status_date_idx` (`status`,`date`),
  KEY `BoardroomBooking_reviewedById_fkey` (`reviewedById`),
  CONSTRAINT `BoardroomBooking_boardroomId_fkey` FOREIGN KEY (`boardroomId`) REFERENCES `Boardroom` (`id`) ON DELETE RESTRICT ON UPDATE CASCADE,
  CONSTRAINT `BoardroomBooking_reviewedById_fkey` FOREIGN KEY (`reviewedById`) REFERENCES `User` (`id`) ON DELETE SET NULL ON UPDATE CASCADE,
  CONSTRAINT `BoardroomBooking_userId_fkey` FOREIGN KEY (`userId`) REFERENCES `User` (`id`) ON DELETE RESTRICT ON UPDATE CASCADE
) ENGINE=InnoDB AUTO_INCREMENT=2 DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;
/*!40101 SET character_set_client = @saved_cs_client */;

--
-- Dumping data for table `BoardroomBooking`
--

LOCK TABLES `BoardroomBooking` WRITE;
/*!40000 ALTER TABLE `BoardroomBooking` DISABLE KEYS */;
INSERT INTO `BoardroomBooking` VALUES (1,1,2,'MEETING','xyz',NULL,2,'2026-12-14',600,720,'APPROVED',NULL,NULL,1,'2026-12-11 13:04:55.477','2026-12-11 12:57:06.944','2026-12-11 13:04:55.479');
/*!40000 ALTER TABLE `BoardroomBooking` ENABLE KEYS */;
UNLOCK TABLES;

--
-- Table structure for table `InventoryCategory`
--

DROP TABLE IF EXISTS `InventoryCategory`;
/*!40101 SET @saved_cs_client     = @@character_set_client */;
/*!50503 SET character_set_client = utf8mb4 */;
CREATE TABLE `InventoryCategory` (
  `id` int NOT NULL AUTO_INCREMENT,
  `name` varchar(100) COLLATE utf8mb4_unicode_ci NOT NULL,
  `code` varchar(20) COLLATE utf8mb4_unicode_ci NOT NULL,
  `description` varchar(255) COLLATE utf8mb4_unicode_ci DEFAULT NULL,
  `sortOrder` int NOT NULL DEFAULT '0',
  `createdAt` datetime(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
  PRIMARY KEY (`id`),
  UNIQUE KEY `InventoryCategory_name_key` (`name`),
  UNIQUE KEY `InventoryCategory_code_key` (`code`)
) ENGINE=InnoDB AUTO_INCREMENT=4 DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;
/*!40101 SET character_set_client = @saved_cs_client */;

--
-- Dumping data for table `InventoryCategory`
--

LOCK TABLES `InventoryCategory` WRITE;
/*!40000 ALTER TABLE `InventoryCategory` DISABLE KEYS */;
INSERT INTO `InventoryCategory` VALUES (1,'Housekeeping (HK)','HK','Cleaning and hygiene supplies',1,'2026-12-11 12:43:24.701'),(2,'Stationery','STATIONERY','Office stationery and paper',2,'2026-12-11 12:43:24.708'),(3,'Pantry','PANTRY','Tea, coffee, snacks and water',3,'2026-12-11 12:43:24.711');
/*!40000 ALTER TABLE `InventoryCategory` ENABLE KEYS */;
UNLOCK TABLES;

--
-- Table structure for table `InventoryItem`
--

DROP TABLE IF EXISTS `InventoryItem`;
/*!40101 SET @saved_cs_client     = @@character_set_client */;
/*!50503 SET character_set_client = utf8mb4 */;
CREATE TABLE `InventoryItem` (
  `id` int NOT NULL AUTO_INCREMENT,
  `name` varchar(150) COLLATE utf8mb4_unicode_ci NOT NULL,
  `categoryId` int NOT NULL,
  `description` varchar(500) COLLATE utf8mb4_unicode_ci DEFAULT NULL,
  `unit` varchar(30) COLLATE utf8mb4_unicode_ci NOT NULL,
  `quantity` decimal(12,2) NOT NULL DEFAULT '0.00',
  `minStockLevel` decimal(12,2) NOT NULL DEFAULT '0.00',
  `location` varchar(150) COLLATE utf8mb4_unicode_ci DEFAULT NULL,
  `isActive` tinyint(1) NOT NULL DEFAULT '1',
  `createdAt` datetime(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
  `updatedAt` datetime(3) NOT NULL,
  PRIMARY KEY (`id`),
  KEY `InventoryItem_categoryId_isActive_idx` (`categoryId`,`isActive`),
  KEY `InventoryItem_name_idx` (`name`),
  CONSTRAINT `InventoryItem_categoryId_fkey` FOREIGN KEY (`categoryId`) REFERENCES `InventoryCategory` (`id`) ON DELETE RESTRICT ON UPDATE CASCADE
) ENGINE=InnoDB AUTO_INCREMENT=17 DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;
/*!40101 SET character_set_client = @saved_cs_client */;

--
-- Dumping data for table `InventoryItem`
--

LOCK TABLES `InventoryItem` WRITE;
/*!40000 ALTER TABLE `InventoryItem` DISABLE KEYS */;
INSERT INTO `InventoryItem` VALUES (1,'Floor Cleaner',1,'Phenyl-based floor cleaner, 1 L','Bottles',12.00,4.00,'Housekeeping store',1,'2026-12-11 12:50:07.788','2026-12-11 12:50:07.788'),(2,'Handwash',1,'Liquid handwash refill, 500 ml','Bottles',18.00,6.00,'Housekeeping store',1,'2026-12-11 12:50:07.795','2026-12-11 12:50:07.795'),(3,'Garbage Bags',1,'Large black garbage bags (30 per pack)','Packets',25.00,8.00,'Housekeeping store',1,'2026-12-11 12:50:07.798','2026-12-11 12:50:07.798'),(4,'Tissue Paper',1,'2-ply facial tissue boxes','Packets',6.00,10.00,'Housekeeping store',1,'2026-12-11 12:50:07.801','2026-12-11 12:50:07.801'),(5,'Room Freshener',1,'Aerosol room freshener','Cans',8.00,3.00,'Housekeeping store',1,'2026-12-11 12:50:07.804','2026-12-11 12:50:07.804'),(6,'Pens',2,'Blue ball pens','Pieces',150.00,40.00,'Stationery cabinet',1,'2026-12-11 12:50:07.805','2026-12-11 12:50:07.805'),(7,'Notebooks',2,'A5 ruled notebooks, 160 pages','Pieces',45.00,15.00,'Stationery cabinet',1,'2026-12-11 12:50:07.807','2026-12-11 12:50:07.807'),(8,'A4 Paper',2,'75 GSM A4 copier paper (500 sheets)','Reams',20.00,8.00,'Printer room',1,'2026-12-11 12:50:07.810','2026-12-11 12:50:07.810'),(9,'Staplers',2,'Standard desk stapler','Pieces',10.00,3.00,'Stationery cabinet',1,'2026-12-11 12:50:07.812','2026-12-11 12:50:07.812'),(10,'Markers',2,'Whiteboard markers, assorted colours','Pieces',0.00,10.00,'Stationery cabinet',1,'2026-12-11 12:50:07.814','2026-12-11 12:50:07.814'),(11,'Tea',3,'Assam CTC tea, 250 g','Packets',14.00,5.00,'Pantry shelf',1,'2026-12-11 12:50:07.815','2026-12-11 12:50:07.815'),(12,'Coffee',3,'Instant coffee, 200 g','Jars',6.00,2.00,'Pantry shelf',1,'2026-12-11 12:50:07.817','2026-12-11 12:50:07.817'),(13,'Sugar',3,'Refined sugar','Kg',9.50,3.00,'Pantry shelf',1,'2026-12-11 12:50:07.820','2026-12-11 12:50:07.820'),(14,'Milk',3,'Toned milk (delivered daily)','Litres',4.00,5.00,'Pantry fridge',1,'2026-12-11 12:50:07.822','2026-12-11 12:50:07.822'),(15,'Biscuits',3,'Assorted biscuit packets','Packets',30.00,10.00,'Pantry shelf',1,'2026-12-11 12:50:07.824','2026-12-11 12:50:07.824'),(16,'Drinking Water',3,'20 L water cans','Bottles',40.00,12.00,'Pantry',1,'2026-12-11 12:50:07.826','2026-12-11 12:50:07.826');
/*!40000 ALTER TABLE `InventoryItem` ENABLE KEYS */;
UNLOCK TABLES;

--
-- Table structure for table `InventoryTransaction`
--

DROP TABLE IF EXISTS `InventoryTransaction`;
/*!40101 SET @saved_cs_client     = @@character_set_client */;
/*!50503 SET character_set_client = utf8mb4 */;
CREATE TABLE `InventoryTransaction` (
  `id` int NOT NULL AUTO_INCREMENT,
  `itemId` int NOT NULL,
  `userId` int NOT NULL,
  `type` enum('STOCK_IN','STOCK_OUT','USAGE') COLLATE utf8mb4_unicode_ci NOT NULL,
  `quantity` decimal(12,2) NOT NULL,
  `balanceAfter` decimal(12,2) NOT NULL,
  `note` varchar(255) COLLATE utf8mb4_unicode_ci DEFAULT NULL,
  `createdAt` datetime(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
  PRIMARY KEY (`id`),
  KEY `InventoryTransaction_itemId_createdAt_idx` (`itemId`,`createdAt`),
  KEY `InventoryTransaction_userId_createdAt_idx` (`userId`,`createdAt`),
  KEY `InventoryTransaction_type_createdAt_idx` (`type`,`createdAt`),
  CONSTRAINT `InventoryTransaction_itemId_fkey` FOREIGN KEY (`itemId`) REFERENCES `InventoryItem` (`id`) ON DELETE RESTRICT ON UPDATE CASCADE,
  CONSTRAINT `InventoryTransaction_userId_fkey` FOREIGN KEY (`userId`) REFERENCES `User` (`id`) ON DELETE RESTRICT ON UPDATE CASCADE
) ENGINE=InnoDB AUTO_INCREMENT=16 DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;
/*!40101 SET character_set_client = @saved_cs_client */;

--
-- Dumping data for table `InventoryTransaction`
--

LOCK TABLES `InventoryTransaction` WRITE;
/*!40000 ALTER TABLE `InventoryTransaction` DISABLE KEYS */;
INSERT INTO `InventoryTransaction` VALUES (1,1,1,'STOCK_IN',12.00,12.00,'Opening stock','2026-12-11 12:50:07.791'),(2,2,1,'STOCK_IN',18.00,18.00,'Opening stock','2026-12-11 12:50:07.797'),(3,3,1,'STOCK_IN',25.00,25.00,'Opening stock','2026-12-11 12:50:07.799'),(4,4,1,'STOCK_IN',6.00,6.00,'Opening stock','2026-12-11 12:50:07.803'),(5,5,1,'STOCK_IN',8.00,8.00,'Opening stock','2026-12-11 12:50:07.805'),(6,6,1,'STOCK_IN',150.00,150.00,'Opening stock','2026-12-11 12:50:07.806'),(7,7,1,'STOCK_IN',45.00,45.00,'Opening stock','2026-12-11 12:50:07.809'),(8,8,1,'STOCK_IN',20.00,20.00,'Opening stock','2026-12-11 12:50:07.811'),(9,9,1,'STOCK_IN',10.00,10.00,'Opening stock','2026-12-11 12:50:07.812'),(10,11,1,'STOCK_IN',14.00,14.00,'Opening stock','2026-12-11 12:50:07.816'),(11,12,1,'STOCK_IN',6.00,6.00,'Opening stock','2026-12-11 12:50:07.818'),(12,13,1,'STOCK_IN',9.50,9.50,'Opening stock','2026-12-11 12:50:07.821'),(13,14,1,'STOCK_IN',4.00,4.00,'Opening stock','2026-12-11 12:50:07.823'),(14,15,1,'STOCK_IN',30.00,30.00,'Opening stock','2026-12-11 12:50:07.825'),(15,16,1,'STOCK_IN',40.00,40.00,'Opening stock','2026-12-11 12:50:07.827');
/*!40000 ALTER TABLE `InventoryTransaction` ENABLE KEYS */;
UNLOCK TABLES;

--
-- Table structure for table `Notification`
--

DROP TABLE IF EXISTS `Notification`;
/*!40101 SET @saved_cs_client     = @@character_set_client */;
/*!50503 SET character_set_client = utf8mb4 */;
CREATE TABLE `Notification` (
  `id` int NOT NULL AUTO_INCREMENT,
  `userId` int NOT NULL,
  `type` enum('SUCCESS','INFO','WARNING','ERROR') COLLATE utf8mb4_unicode_ci NOT NULL DEFAULT 'INFO',
  `title` varchar(150) COLLATE utf8mb4_unicode_ci NOT NULL,
  `message` varchar(500) COLLATE utf8mb4_unicode_ci NOT NULL,
  `link` varchar(255) COLLATE utf8mb4_unicode_ci DEFAULT NULL,
  `isRead` tinyint(1) NOT NULL DEFAULT '0',
  `createdAt` datetime(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
  PRIMARY KEY (`id`),
  KEY `Notification_userId_isRead_createdAt_idx` (`userId`,`isRead`,`createdAt`),
  CONSTRAINT `Notification_userId_fkey` FOREIGN KEY (`userId`) REFERENCES `User` (`id`) ON DELETE RESTRICT ON UPDATE CASCADE
) ENGINE=InnoDB AUTO_INCREMENT=4 DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;
/*!40101 SET character_set_client = @saved_cs_client */;

--
-- Dumping data for table `Notification`
--

LOCK TABLES `Notification` WRITE;
/*!40000 ALTER TABLE `Notification` DISABLE KEYS */;
INSERT INTO `Notification` VALUES (1,2,'INFO','Welcome, Arnav!','Use this app to record inventory usage, see your assets and book the boardroom.','/dashboard',0,'2026-12-11 12:52:23.014'),(2,1,'INFO','New boardroom request','Arnav Kulkarni requested \"xyz\" on 14 Dec 2026, 10:00 AM – 12:00 PM.','/boardroom',0,'2026-12-11 12:57:06.948'),(3,2,'SUCCESS','Boardroom request approved','\"xyz\" on 14 Dec 2026, 10:00 AM – 12:00 PM is confirmed.','/my-requests',0,'2026-12-11 13:04:55.483');
/*!40000 ALTER TABLE `Notification` ENABLE KEYS */;
UNLOCK TABLES;

--
-- Table structure for table `User`
--

DROP TABLE IF EXISTS `User`;
/*!40101 SET @saved_cs_client     = @@character_set_client */;
/*!50503 SET character_set_client = utf8mb4 */;
CREATE TABLE `User` (
  `id` int NOT NULL AUTO_INCREMENT,
  `name` varchar(100) COLLATE utf8mb4_unicode_ci NOT NULL,
  `email` varchar(191) COLLATE utf8mb4_unicode_ci NOT NULL,
  `passwordHash` varchar(255) COLLATE utf8mb4_unicode_ci NOT NULL,
  `role` enum('SUPER_ADMIN','EMPLOYEE') COLLATE utf8mb4_unicode_ci NOT NULL DEFAULT 'EMPLOYEE',
  `department` varchar(100) COLLATE utf8mb4_unicode_ci DEFAULT NULL,
  `phone` varchar(20) COLLATE utf8mb4_unicode_ci DEFAULT NULL,
  `isActive` tinyint(1) NOT NULL DEFAULT '1',
  `sessionVersion` int NOT NULL DEFAULT '0',
  `lastLoginAt` datetime(3) DEFAULT NULL,
  `createdAt` datetime(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
  `updatedAt` datetime(3) NOT NULL,
  PRIMARY KEY (`id`),
  UNIQUE KEY `User_email_key` (`email`),
  KEY `User_role_isActive_idx` (`role`,`isActive`)
) ENGINE=InnoDB AUTO_INCREMENT=3 DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;
/*!40101 SET character_set_client = @saved_cs_client */;

--
-- Dumping data for table `User`
--

LOCK TABLES `User` WRITE;
/*!40000 ALTER TABLE `User` DISABLE KEYS */;
INSERT INTO `User` VALUES (1,'Avinash','exec.assistant@imagicaaworld.com','$2b$12$Vj2j9ZlmvBCwi1JewPWBqumfNrAJlxxAaKBqXAzrg/5L2H.iaJPaC','SUPER_ADMIN','Administration',NULL,1,0,'2026-12-14 04:17:14.963','2026-12-11 12:50:07.778','2026-12-14 04:17:14.973'),(2,'Arnav Kulkarni','arnavpk@gmail.com','$2b$12$a54AoVuSJ6LRkExj2/eTDOZtyOUsUTFbPspiMSdciW5qSVGV/fIhK','EMPLOYEE','IT',NULL,1,0,'2026-12-11 12:56:46.201','2026-12-11 12:52:23.011','2026-12-11 12:56:46.204');
/*!40000 ALTER TABLE `User` ENABLE KEYS */;
UNLOCK TABLES;
/*!40103 SET TIME_ZONE=@OLD_TIME_ZONE */;

/*!40101 SET SQL_MODE=@OLD_SQL_MODE */;
/*!40014 SET FOREIGN_KEY_CHECKS=@OLD_FOREIGN_KEY_CHECKS */;
/*!40014 SET UNIQUE_CHECKS=@OLD_UNIQUE_CHECKS */;
/*!40101 SET CHARACTER_SET_CLIENT=@OLD_CHARACTER_SET_CLIENT */;
/*!40101 SET CHARACTER_SET_RESULTS=@OLD_CHARACTER_SET_RESULTS */;
/*!40101 SET COLLATION_CONNECTION=@OLD_COLLATION_CONNECTION */;
/*!40111 SET SQL_NOTES=@OLD_SQL_NOTES */;

-- Dump completed on 2026-12-14 10:24:36
