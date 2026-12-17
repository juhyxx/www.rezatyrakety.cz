-- Lokální databáze pro Docker (docker-entrypoint-initdb.d).
-- Vygenerováno z produkční zálohy 2026-12-17 + db/migrations 001–010.
-- Neobsahuje účty administrace; první účet viz admin/AGENTS.md

-- MySQL dump 10.14  Distrib 5.5.64-MariaDB, for debian-linux-gnu (x86_64)
--
-- Host: localhost    Database: db
-- ------------------------------------------------------
-- Server version	5.5.64-MariaDB-1~trusty

/*!40101 SET @OLD_CHARACTER_SET_CLIENT=@@CHARACTER_SET_CLIENT */;
/*!40101 SET @OLD_CHARACTER_SET_RESULTS=@@CHARACTER_SET_RESULTS */;
/*!40101 SET @OLD_COLLATION_CONNECTION=@@COLLATION_CONNECTION */;
/*!40101 SET NAMES utf8 */;
/*!40103 SET @OLD_TIME_ZONE=@@TIME_ZONE */;
/*!40103 SET TIME_ZONE='+00:00' */;
/*!40014 SET @OLD_UNIQUE_CHECKS=@@UNIQUE_CHECKS, UNIQUE_CHECKS=0 */;
/*!40014 SET @OLD_FOREIGN_KEY_CHECKS=@@FOREIGN_KEY_CHECKS, FOREIGN_KEY_CHECKS=0 */;
/*!40101 SET @OLD_SQL_MODE=@@SQL_MODE, SQL_MODE='NO_AUTO_VALUE_ON_ZERO' */;
/*!40111 SET @OLD_SQL_NOTES=@@SQL_NOTES, SQL_NOTES=0 */;

--
-- Table structure for table `clubs`
--

DROP TABLE IF EXISTS `clubs`;
/*!40101 SET @saved_cs_client     = @@character_set_client */;
/*!40101 SET character_set_client = utf8 */;
CREATE TABLE `clubs` (
  `id` int(11) NOT NULL AUTO_INCREMENT,
  `name` varchar(250) COLLATE utf8_czech_ci NOT NULL DEFAULT '',
  `street` varchar(250) COLLATE utf8_czech_ci DEFAULT NULL,
  `city` varchar(250) COLLATE utf8_czech_ci NOT NULL DEFAULT '',
  `website` varchar(250) COLLATE utf8_czech_ci DEFAULT NULL,
  `gps` varchar(250) COLLATE utf8_czech_ci DEFAULT NULL,
  `is_festival` tinyint(1) NOT NULL DEFAULT '0',
  `is_active` tinyint(1) NOT NULL DEFAULT '1',
  PRIMARY KEY (`id`)
) ENGINE=MyISAM AUTO_INCREMENT=186 DEFAULT CHARSET=utf8 COLLATE=utf8_czech_ci;
/*!40101 SET character_set_client = @saved_cs_client */;

--
-- Dumping data for table `clubs`
--

LOCK TABLES `clubs` WRITE;
/*!40000 ALTER TABLE `clubs` DISABLE KEYS */;
INSERT INTO `clubs` VALUES (1,'Casino Royal',NULL,'Dobřany',NULL,'49°39\'16.13\"N,13°17\'25.94\"E',0,0),(2,'Kerio',NULL,'Plzeň',NULL,'49°44\'45.55\"N,13°22\'57.95\"E',0,0),(3,'The Pub','Prešovská 16','Plzeň','http://www.thepub.cz','49°44\'48.37\"N,13°22\'28.35\"E',0,0),(4,'New Club','Prešovská 3','Plzeň',NULL,'49°44\'47.22\"N,13°22\'33.49\"E',0,0),(5,'Hospoda u Jima','Staniční 2','Plzeň - Doubravka',NULL,'49°45\'29.36\"N,13°25\'4.63\"E',0,0),(6,'Akord','V celnici 4','Praha','http://www.akord-jazz.com','50°5\'17.4\"N,14°25\'49.13\"E',0,1),(7,'Majáles',NULL,'Plzeň','http://plzen.majales.cz','49°45\'38.02\"N,13°21\'45.1\"E',0,1),(8,'Cardinal club','Kardinála Berana 10','Plzeň','http://www.balda.cz/cc/','49°44\'37.82\"N,13°22\'12.61\"E',0,0),(9,'Kerio MusicFestival',NULL,'Plzeň - Hradiště','http://musicfest.kerio.cz','49°42\'38.67\"N,13°23\'58.05\"E',1,0),(10,'Motorest',NULL,'Dobřany',NULL,'49°40\'36.21\"N,13°19\'30.73\"E',0,0),(11,'Statek',NULL,'Býkov',NULL,'49°51\'31.72\"N,13°25\'13.43\"E',0,0),(12,'Na Bayerce',NULL,'Vstiš',NULL,'49°38\'34.94\"N,13°14\'53.19\"E',0,0),(13,'Klub Morrison','Vítězství 20/3','Mariánské Lázně-Hamrníky','http://www.klubmorrison.info','49°57\'5.07\"N,12°41\'10.75\"E',0,1),(14,'Blues sklep','Liliová ulice','Praha','http://www.bluessklep.cz','50°5\'8.54\"N,14°24\'59.03\"E',0,0),(15,'JEKYLLHYDE club','Americká 1','Plzeň','http://www.jekyllhyde.cz','49°44\'37.76\"N,13°22\'21.76\"E',0,0),(16,'Jazz Blues Pub','Víta Nejedlého 4707/3','Most','http://www.jazzbluespub.com','50°29\'52.1\"N,13°38\'22.12\"E',0,1),(17,'Marty\'s club','Jirsíkova 2','České Budějovice',NULL,'48°58\'22.28\"N,14°28\'37.48\"E',0,1),(18,'Hotel Continental','Zbrojnická 8','Plzeň',NULL,'49°44\'46.23\"N,13°22\'45.64\"E',0,0),(19,'A Studio Rubín','Malostranské nám. 9','Praha','http://www.astudiorubin.cz','50°5\'15.68\"N,14°24\'10.41\"E',0,0),(20,'Café Na půl cesty','Centrální park Pankrác','Praha','http://www.greendoors.cz/cafeindex.htm','50°2\'59.34\"N,14°25\'53.43\"E',0,1),(21,'Klub Kapsa','Klatovská 140','Plzeň',NULL,'49°43\'49.83\"N,13°22\'11.37\"E',0,0),(22,'Kavárna & Klub Velbloud','U Tří lvů 4','České Budějovice','https://www.facebook.com/MusicBarVelbloud?locale=cs_CZ','48°58\'15.84\"N,14°28\'46.06\"E',0,1),(23,'Jet Club','Orebitská 5','Praha 3 - Žižkov','http://www.jetclub.cz','50°5\'10.78\"N,14°26\'47.48\"E',0,1),(24,'Blues Rock Club','Nádražní ulice 39/76','Praha - Smíchov','http://www.bluesrockclub.cz/','50°4\'0.66\"N,14°24\'27.66\"E',0,0),(25,'Mravenčí skála','Kosmonautů 1266','Strakonice','http://www.mravenciskala.wz.cz','49°15\'34.89\"N,13°53\'40.04\"E',0,0),(26,'Motoráj klub','Novovysočanská 892/2b','Praha 9, Krejcárek','http://www.motorajclub.cz','50°5\'50.67\"N,14°28\'48.93\"E',0,0),(27,'House Of Blues','Černická 10','Plzeň','http://www.houseofblues.cz','49°44\'21.86\"N,13°22\'50.67\"E',0,0),(28,'Highway 61','Jirsíkova 2','České Budějovice','https://club-highway61.cz','48°58\'34.27\"N,14°28\'33.27\"E',0,1),(29,'XT3','Rokycanova 29','Praha 3 - Žižkov','http://www.xt3.cz','50°5\'9.87\"N,14°27\'19.19\"E',0,0),(30,'Hifi klub','Náměstí Republiky 12','Plzeň',NULL,'49°44\'49.04\"N,13°22\'42.55\"E',0,1),(31,'Venkovní podium',NULL,'Řepice u Strakonic',NULL,'49°16\'50.53\"N,13°56\'0.68\"E',0,1),(32,'Vstiš',NULL,'Vstiš',NULL,'50.0772142N, 14.4612781E',0,0),(33,'Kulturní kavárna Jabloň','Krátká 2','Plzeň','http://www.jablon.eu','49°44\'51.24\"N,13°21\'43.77\"E',0,0),(34,'KD Žilov',NULL,'Žilov','http://www.volny.cz/zilovska_beseda/','49°50\'21.48\"N,13°18\'19.74\"E',0,1),(35,'Nezbavětice',NULL,'Nezbavětice',NULL,'49°39\'17.38\"N,13°28\'40.43\"E',0,1),(36,'Autoservis',NULL,'Zruč u Plzně','','49°48\'25.61\"N,13°25\'42.12\"E',0,0),(37,'Autocamp',NULL,'Habr u Volduch','http://home.tiscali.cz/cz353401/atc-habr/cz.html','49°47\'27.4\"N,13°39\'1.55\"E',0,0),(38,'Buena Vista Club','Kollárova 20','Plzeň','http://www.buenavistaclub.cz','49°44\'51.947\"N, 13°22\'8.316\"E',0,1),(39,'Stodola',NULL,'Chloumek u Kasejovic',NULL,'49°29\'4.54\"N,13°43\'36.51\"E',0,0),(40,'Bumerang Music Club','Víta Nejedlého 4707/3','Most','http://www.musicpub.cz','50°29\'52.1\"N,13°38\'22.12\"E',0,0),(41,'Plzeňský Prazdroj',NULL,'Plzeň',NULL,'49.7480722N, 13.3895206E',0,1),(42,'Nepomuk',NULL,'Nepomuk',NULL,'49.4861628N, 13.5822533E',0,1),(43,'Divadélko JoNáš','Kopeckého sady 13','Plzeň','http://www.espritplzen.cz','49°44\'39.317\"N, 13°22\'35.886\"E',0,0),(44,'U Havránka','Hřbitovní 873/24','Plzeň',NULL,'49°45\'18.914\"N, 13°25\'34.586\"E',0,0),(143,'BUNKR Music Club ','nám. Tržní 1385/8','Liberec','www.facebook.com/BunkrMusicClub/','50°48\'38.087\"N, 15°3\'7.709\"E',0,1),(46,'Svoboda','Za mostní branou 5','Cheb',NULL,'50°5\'0.508\"N, 12°22\'10.992\"E',0,0),(47,'Jam','Doudlevecká 27','Plzeň','http://www.jam-club.cz','49°44\'19.735\"N, 13°22\'48.169\"E',0,0),(48,'Ledovec','Ledce 1','Ledce','http://www.ledovec.cz','49°49\'18.536\"N, 13°19\'37.876\"E',1,1),(49,'Festival Plzeň Pro Rock',NULL,'Plzeň - Hradiště','http://www.replayrock.cz/plzenprorock.php','49°42\'38.67\"N,13°23\'58.05\"E',1,0),(50,'Kerio MusicFestival','Radčická 2861/2','Plzeň','http://musicfest.kerio.cz','49°45\'1.685\"N, 13°22\'12.262\"E',1,0),(51,'Solnice','Česká 66','České Budějovice','http://www.bazilika.cz/www/','48°58\'35.305\"N, 14°28\'22.134\"E',0,0),(52,'B-klub','Na Palcátech 352','Kralovice',NULL,'49°58\'56.431\"N, 13°29\'5.383\"E',0,0),(53,'Kulturní dům (venkovní parket)',NULL,'Hadačka ',NULL,'49°57\'50.242\"N, 13°27\'20.816\"E',0,0),(54,'zahrada Měšťanské Besedy','Kopeckého sady 59/13','Plzeň',NULL,'49°44\'39.809\"N, 13°22\'36.332\"E',0,0),(55,'Farní zahrada',NULL,'Staré Sedliště',NULL,'49°44\'31.3\"N, 12°41\'24.823\"E',0,0),(56,'Chapeau Rouge','Jakubská 647/2','Praha','http://www.chapeaurouge.cz','50°5\'17.082\"N, 14°25\'29.329\"E',0,0),(57,'Anděl Café - Music Bar','Bezručova 7','Plzeň','http://www.andelcafe.cz','49°44\'43.223\"N, 13°22\'37.641\"E',0,1),(58,'Klub Paderewski, Divadlo Husovka','Husovo nám. 2','Karlovy Vary','http://www.husovka.info','50°13\'11.879\"N, 12°52\'50.519\"E',0,1),(59,'Kulturní centrum Rakovník','Na Sekyře 2377','Rakovník','http://www.kulturnicentrum.cz/','50°6\'13.325\"N, 13°44\'0.237\"E',0,1),(60,'Pohoda','Československé armády 30','Kadaň','http://www.facebook.com/group.php?v=wall&gid=207390620444','50°22\'39.478\"N, 13°16\'6.871\"E',0,1),(61,'Utopie','Poděbradova 12','Plzeň','http://www.utopierock.cz','49°44\'48.268\"N, 13°22\'4.269\"E',0,0),(62,'Rock for J.K.','Hřiště','Manětín',NULL,'49°59\'26.763\"N, 13°14\'10.139\"E',1,1),(63,'Rock Klub Kain','Husitská 1','Praha','http://www.kain.cz/','50.0872314N, 14.4440200E',0,0),(64,' Sokolovna Blovice','Tyršova 270','Blovice',NULL,'49.5789756N, 13.5390183E',0,1),(65,'Carpe Diem','Jičínská 4','Praha','http://carpediempraha.cz','50.0772142N, 14.4612781E',0,0),(66,'Kryt CO (pod klášterem)',NULL,'Plasy','http://www.ntm.cz/aktualita/11-1282012-plaska-pout','49°56\'4.608\"N, 13°23\'24.530\"E',0,0),(67,'U Faflíků na dvoře',NULL,'Rousínov u Rakovníka',NULL,'50.0202461N, 13.6761225E',0,0),(68,'Festival Živá ulice',NULL,'Plzeň','http://www.zivaulice.eu','49.7450281N, 13.3758978E',1,1),(69,'U koblížka',NULL,'Plzeň-Černice',NULL,'49°41\'52.325\"N, 13°24\'49.957\"E',0,1),(70,'Exit-us','Sokolovská 972/195','Praha 9','http://www.exitchmelnice.cz/','50°6\'25.920\"N, 14°29\'20.429\"E',0,0),(71,'KD',NULL,'Horní Bělá',NULL,'49°53\'19.781\"N, 13°15\'57.291\"E',0,1),(72,'U Jána','Nádražní 18','Plzeň',NULL,'49°44\'42.423\"N, 13°23\'12.212\"E',0,1),(73,'Zach\'s Pub','Palackého nám. 2','Plzeň','http://www.zachspub.cz','49.7482117N, 13.3709853E',0,1),(74,'Sokolovna','Palackého','Podivín',NULL,'48.8297775N, 16.8474864E',0,1),(75,'Únětický pivovar','Rýznerova 19/5','Únětice','http://www.unetickypivovar.cz/','50°8\'56.335\"N, 14°21\'15.365\"E',0,0),(76,'Rocknwall ','Sady 5.května 24','Plzeň','http://www.rocknwall.cz','49°44\'57.754\"N, 13°22\'46.290\"E',0,0),(77,'Vlašský dvůr','Havlíčkovo náměstí','Kutná Hora',NULL,'49°56\'53.884\"N, 15°16\'6.603\"E',0,0),(78,'Kontejnery k světu ','Lochotinský pavilonek','Plzeň','https://www.facebook.com/pages/Showpoint-CZ/445808712157899','49.7614989N, 13.3652028E',1,0),(79,'Prostor','tř.J.P.Koubka 23','Blatná','http://www.restaurace-prostor.cz/','49°25\'38.368\"N, 13°52\'56.303\"E',0,1),(80,'Šeříkovka','Šeříková 2428/13','Plzeň 2','http://www.serikovka.cz/','49°43\'26.549\"N, 13°24\'23.663\"E',0,1),(81,' KC Nová Beseda','Slavětínská 120','Praha 9 – Klánovice','http://kcnovabeseda.cz/','50°5\'48.646\"N, 14°40\'13.191\"E',0,1),(82,'Bus Restaurant',NULL,'Ostrov u Stříbra',NULL,'49°41\'59.693\"N, 13°2\'36.356\"E',0,0),(83,'Pivovar',NULL,'Chříč',NULL,'49°58\'17.314\"N, 13°38\'47.586\"E',0,1),(84,'Chebské dvorky',NULL,'Cheb','http://chebskedvorky.galerie4.cz/','50°4\'38.101\"N, 12°22\'2.646\"E',1,1),(85,'Zahrada','Vosí č.p. 7','Švihov','','49.4601736N, 13.3179536E',0,0),(86,'Kemp',NULL,'Kralovice',NULL,'49°58\'59.273\"N, 13°28\'14.817\"E',0,0),(87,'Hospůdka na Sportovním areálu','Sportovní 515','Zruč-Senec',NULL,'49°48\'14.719\"N, 13°25\'26.225\"E',0,0),(88,'Hudební klub Irská','Sedlecká 1','Karlovy Vary','https://www.facebook.com/hudebniklubIrska?fref=ts','50.2367992N, 12.8647708E',0,1),(89,'HIGHWAY 61 Jazz & Blues Club','Jirsíkova 2','České Budějovice','http://www.club-highway61.cz/','48.9719972N, 14.4759278E',0,1),(90,'Restaurace a bar ŠACHMAT','Purkyňova 994/29','Plzeň - Jižní Předměstí','http://www.sach-mat.cz','49.7408133N, 13.3749525E',1,1),(91,'FAV ZČU v Plzni ','Univerzitní 8','Plzeň',NULL,'49.7267317N, 13.3520842E',1,0),(92,'Sitcom music club & bar','Prešovská 16','Plzeň',NULL,'49.7467781N, 13.3745450E',0,0),(93,'Festival','Národní 400','Habartov','http://muzeum-habartov.eu/','50.1873286N, 12.5658917E',0,1),(94,'Kafe? Panoptikum','Kardinála Berana 14','Plzeň ','http://panco.cz/','49.7436228N, 13.3701428E',0,0),(95,'Rebel Alfa Music Club','Americká 663/17','Plzeň','http://www.alfarebel.cz/','49.7437889N, 13.3749503E',0,0),(96,'Museum Czech Underground','Chvalšinská','Český Krumlov',NULL,'48.8179600N, 14.3058786E',0,1),(97,'Gambrinus Den','U branky','Plzeň','http://www.gambrinus.cz/gambrinusden','49.7450558N, 13.3758689E',1,1),(98,'Dny Světlé - Evropský den sousedů','Karoliny Světlé 13','Plzeň',NULL,'49.7650592N, 13.3669344E',1,1),(99,'Restaurace Music Club Karlov','Na Pomezí 22','Plzeň','https://rmckarlovplzen.eatbu.com/','49.7346533N, 13.3485733E',0,0),(100,'TechHeavenCZ','Cukrovarská 20','Plzeň',NULL,'49.7367678N, 13.3816147E',0,0),(101,'Městská plovárna Plzeň','Doudlevecká 71','Plzeň','http://plovarna.plzne.cz/kontakt/','49.7324675N, 13.3796231E',0,1),(102,'Vinyl Club & Café','Klatovská třída 138','Plzeň','https://www.facebook.com/vinylclubcafe/','49.7307817N, 13.3696708E',0,1),(103,'Lidový dům','Raisova 2','Starý Plzenec',NULL,'49.7026061N, 13.4704475E',1,1),(104,'Proluka',NULL,'Plzeň',NULL,'49°44\'48.588\"N, 13°22\'46.478\"E',1,1),(105,'Restaurace Kotva Hracholusky',NULL,'Úlice','https://www.facebook.com/Restaurace-Kotva-Hracholusky-716546948455299','49.7906494N, 13.1704139E',0,1),(106,'Pod Kopcem','Božkovské náměstí 101/18','Plzeň-Božkov',NULL,'49.7324928N, 13.4237250E',0,1),(107,'Soukromá akce',NULL,'Pavlovice',NULL,'49°49\'16.474\"N, 12°46\'43.137\"E',0,1),(108,'Bar u Kylla','Resslova 17','Plzeň','https://www.facebook.com/barukylla/','49°44\'30.315\"N, 13°22\'39.701\"E',0,1),(109,'Hostinec pod rozhlednou',NULL,'Železný Újezd',NULL,'49°33\'45.486\"N, 13°40\'28.176\"E',0,1),(110,'U Branky',NULL,'Plzeň',NULL,'49°44\'42.158\"N, 13°22\'33.212\"E',1,1),(111,'lokál U Jirky Plzeň','Doudlevecká 437/9','Plzeň',NULL,'49°44\'23.319\"N, 13°22\'46.878\"E',0,1),(112,'Hospoda Tachovská','Tachovská 2189','Plzeň','https://www.hospoda-tachovska.cz/o-nas-3/','49.7838350N, 13.3823936E',0,1),(113,'U Křelovců','Mikulášské náměstí 20','Plzeň',NULL,'49°44\'18.801\"N, 13°23\'15.686\"E',0,0),(114,'Bar U Souseda','Prešovská 197/16','Plzeň',NULL,'49°44\'48.142\"N, 13°22\'28.239\"E',0,0),(115,'Bílej Medvěd','Prokopova 336','Plzeň ',NULL,'49°44\'29.997\"N, 13°22\'45.079\"E',0,0),(116,'Restaurace U Komína','Karlovarská 123/126','Plzeň 1',NULL,'49.7727689N, 13.3626000E',0,1),(118,'Rock Club Prdel','Třída Míru 1540','Beroun','https://rokac-prdel-cz.webnode.cz','49°57\'26.291\"N, 14°3\'2.591\"E',0,1),(119,'Gambrinus klub Lovosice','Přívozní 1183/11','Lovosice','https://www.facebook.com/p/Rock-klub-Gambrinus-Lovosice-100049284806827','50°31\'0.913\"N, 14°3\'23.322\"E',0,1),(121,'Club Mrtvej Kostelnik','Plzenecká 14','Plzeň 2-Slovany',NULL,'49°44\'11.502\"N, 13°23\'24.256\"E',0,1),(122,'Music club U Košile','Plzeňská 39','Klatovy','https://www.facebook.com/profile.php?id=100063527354648','49°24\'1.627\"N, 13°17\'36.014\"E',0,1),(123,'Death Magnetic Rock Club','Poděbradova 88','Domažlice',NULL,'49°26\'28.572\"N, 12°55\'58.980\"E',0,1),(124,'Kulturní centrum Falcon','Kpt. Jaroše 118',' Klatovy',NULL,'49.3956681N, 13.2902044E',0,1),(125,'Music Club Střelnice','Pražská 22','Klatovy',NULL,'49.3972314N, 13.2944269E',0,1),(126,'Raven Fest','Mozartova 1','Plzeň',NULL,'49.7690261N, 13.3758422E',0,1),(127,'Rockle','Na Sadech 2036/18','České Budějovice','https://www.facebook.com/RockleKlub/?locale=cs_CZ','48.9769397N, 14.4781442E',0,1),(128,'Kladívko','Velká Hradební 619/33','Ústí nad Labem',NULL,'50.6622900N, 14.0419658E',0,1),(129,'Auto Da Fé','Ocelárenská 1793\r\n','Kladno','http://autodafe.eu','50.1454389N, 14.1074900E',0,1),(130,'Jazz Rock Café','Přátelství 2','Cheb','https://www.facebook.com/JazzRockCafeCheb','50.0739625N, 12.3559625E',0,0),(131,'U Strejčka','Malé Valy 303/19','Nymburk',NULL,'50.1877275N, 15.0399708E',0,1),(132,'Klub Dole','Kosmonautů 4554','Chomutov',NULL,'50.4659139N, 13.4234056E',0,1),(133,'Pohoda Music Club','Žlutická 1840/9a','Plzeň',NULL,'49.7759806N, 13.3601375E',0,1),(134,'Alfa Music Club','Heyrovského 1812','Sokolov',NULL,'50°10\'27.488\"N, 12°39\'27.969\"E',0,1),(135,'Music club Panteon','Tichá 164','Konstantinovy Lázně',NULL,'49.8822500N, 12.9805556E',0,1),(136,'Atom Muzeum','Javor 51','Brdy Míšov','https://www.atommuzeum.cz','49.6262639N, 13.7077508E',0,1),(137,'KD Mrákov',NULL,'Mrákov 55',NULL,'49.4043753N, 12.9518186E',0,1),(138,'Bistro Vlaštovka','Vančurova 53','Klatovy','https://www.bistrovlastovka.cz','49.3954022N, 13.2908050E',0,1),(139,'ChodrockFest','Waldhegerova 529','Domažlice','https://chodrockfest.cz/','49°26\'0.322\"N, 12°55\'20.847\"E',1,1),(140,'Rock start festival','K Divadlu 176','Hrádek u Rokycan','https://www.mestohradek-ro.cz/aktualne/kalendar-akci/slavnosti-mesta-rock-start-festival-2394_327cs.html','49°42\'28.730\"N, 13°39\'40.166\"E',1,1),(141,'K.A.FE','Horní Náves 136','Kyšice',NULL,'49°45\'6.829\"N, 13°29\'14.412\"E',1,1),(142,'Zelená Hora žije','Klášter 1','Nepomuk','https://zelenahorazije.cz/','49°29\'47.508\"N, 13°34\'53.265\"E',1,1),(144,'U Vystřelenýho oka','U božích bojovníků 606/3','Praha 3 - Žižkov','www.uvoka.cz','50°5\'14.034\"N, 14°26\'58.352\"E',0,1),(145,'Klub Labe','Vísecké náměstí 198/2','Hořovice','https://klublabe.cz','49°50\'11.196\"N, 13°54\'33.342\"E',0,1),(146,'Rokáč Vinohrady','Jana Opletala 1707/3','Most','http://www.rokac-vinohrady.cz','50°30\'49.733\"N, 13°37\'58.288\"E',0,1),(147,'Rock Klub Barák','náměstí Smiřických 79','Kostelec nad Černými lesy',NULL,'49°59\'41.908\"N, 14°51\'43.980\"E',0,1),(148,'Music Club JIŽÁK','Matúškova 831/1','Praha',NULL,'50°2\'13.373\"N, 14°30\'53.255\"E',0,1),(149,'Music Bar Za zdí','Beneše z Loun 140','Louny','https://www.musicbarzazdi.cz','50°21\'25.406\"N, 13°47\'39.330\"E',0,1),(150,'Rokáč Music Club ','Tovární 223','Chodov','https://www.facebook.com/profile.php?id=100094714388269','50°14\'21.104\"N, 12°44\'29.175\"E',0,1),(151,'Náplavka na Soutoku',NULL,'Plzeň',NULL,'49.7525794N, 13.3886033E',0,1),(152,'KLUB MUSIC SKLEP','Zámecká 538','Spálené Poříčí','https://music-sklep.cz/','49.6163539N, 13.6095197E',0,1),(153,'Hudební klub Přeštická stodola','Nepomucká 211','Přeštice','http://rockface.rockandpop.cz/prestickastodola','49.5741936N, 13.3346603E',0,1),(154,'HVJEZDA Teplice ','Antonína Sochora 1340','Teplice','https://www.facebook.com/profile.php?id=100044278855173&locale=cs_CZ','50.6470622N, 13.8509817E',0,1),(155,'Čajovna U vysmátý žáby','W. Churchilla 10','Ústí nad Labem','http://vysmatazaba.cz/','50.6649603N, 14.0339367E',0,1),(156,'Dejvická Nádražka','Václavkova','Praha ',NULL,'50.0972336N, 14.4000650E',0,1),(157,'Klub 007 Strahov','Koleje ČVUT, Blok 7\r\nChaloupeckého 1903/6','Praha','https://klub007strahov.cz','50.0809611N, 14.3925611E',0,1),(158,'Ponorka Litvínov','Podkrušnohorská 1720','Litvínov','https://www.ponorka-litvinov.cz','50.6089881N, 13.6267750E',0,1),(159,'Music club Panteon','Tichá 164','Konstantinovy Lázně',NULL,'49.8822447N, 12.9805508E',0,1),(160,'Rock Pub Bumerang ','Na Roudné 37','Plzeň - Roudná','https://www.facebook.com/profile.php?id=61561467137936','49.7542883N, 13.3797253E',0,1),(161,'Balzám Café','Velké náměstí 113/1','Písek','https://balzamcafe.cz/','49.3084286N, 14.1464281E',0,1),(162,'Poldofka','Petra Bezruce 1701','Kladno','https://www.poldofka.cz','50.1395961N, 14.0977381E',0,1),(163,'KNAK','Rooseveltovo náměstí 265/3','Teplice','https://www.knak-teplice.cz','50.6391142N, 13.8053900E',0,1),(164,'Kotelna ','Kpt. Jaroše 1129','Litomyšl','https://www.facebook.com/kotelna/','49.8736803N, 16.3070247E',0,1),(165,'Stoun','J. z Poděbrad 3109','Frýdek-Místek','https://stoun.cz','49.6808764N, 18.3624325E',0,1),(166,'Skalákův mlýn','Meziříčko 31','Meziříčko','https://www.facebook.com/SMPKaOpN/?locale=cs_CZ','49.1088558N, 15.6478069E',1,1),(167,'Rokycanské kulturní léto',NULL,'Rokycany','https://www.rokycany.cz/program-rokycanske-kulturni-leto-2024/d-912429','49.7426981N, 13.5945853E',1,1),(168,'Křimické kulturní léto',NULL,'Křimice','https://umo5.plzen.eu/zivot-v-obvodu/aktualne-z-obvodu/krimicke-kulturni-leto-2024/','49.7576247N, 13.3063364E',1,1),(169,'Plaské kulturní léto',NULL,'Plasy','https://www.pivovarplasy.cz/plaske-kulturni-leto','49.9341625N, 13.3907092E',1,1),(171,'Restaurace Na Slamníku','Wolkerova 12/1a','Praha 6 - Bubeneč','https://na-slamniku.cz','50.1036569N, 14.4085294E',0,1),(172,'U datla','Nádražní 633','Blatná',NULL,'49.4305342N, 13.8751172E',0,1),(173,'Café V lese\r\n','Krymská 12, 101 00','Praha 10 - Vršovice','https://cafevlese.cz/klub/','50.0714367N, 14.4483817E',0,1),(174,'Balbínova poetická hospůdka','Balbínova 6','Praha 2','www.balbinka.cz','50.0769775N, 14.4339253E',0,1),(175,'Prasofest',NULL,'Vlčtejn','http://prasofest.cz/','49.6146167N, 13.4956550E',1,1),(176,'ROCKOVÉ LÉTO NA MŽI\r\n',NULL,'Kozolupy',NULL,'49.7593867N, 13.2365606E',1,1),(177,'Rock´n´Roll v Hrádku',NULL,'Hrádek u Rokycan',NULL,'49°42\'35.715\"N, 13°39\'14.765\"E',1,1),(178,'Krašovický Rockfest',NULL,'Krašovice','https://krasovicky-rockfest.cz','49.8723408N, 13.3052389E',0,1),(179,'Třemfest',NULL,'Letecká','Záluží','49.8156211N, 13.3617947E',0,1),(180,'Festival u Řeky','Družstevní 750','Třemošná',NULL,'49.8232017N, 13.3925211E',1,1),(181,'Divadlo Pod lampou','Havířská 11','Plzeň','https://podlampou.cz','49.7386428N, 13.3695989E',0,1),(182,'Kiwi bar','Husitská 53','Tachov',NULL,'49.7961617N, 12.6323358E',0,1),(183,'',NULL,'Dolní Lukavice',NULL,'49.6019236N, 13.3442303E',0,1),(184,'Koupaliště',NULL,'Loza',NULL,'49.8915747N, 13.2862833E',1,1),(185,'Hasičárna','Tymákovská 239','Sedlec',NULL,'49.6964750N, 13.4935022E',0,1);
/*!40000 ALTER TABLE `clubs` ENABLE KEYS */;
UNLOCK TABLES;

--
-- Table structure for table `concerts`
--

DROP TABLE IF EXISTS `concerts`;
/*!40101 SET @saved_cs_client     = @@character_set_client */;
/*!40101 SET character_set_client = utf8 */;
CREATE TABLE `concerts` (
  `id` int(11) NOT NULL AUTO_INCREMENT,
  `starts_at` datetime NOT NULL DEFAULT '0000-00-00 00:00:00',
  `note` varchar(250) COLLATE utf8_czech_ci NOT NULL DEFAULT '',
  `club_id` int(11) NOT NULL DEFAULT '0',
  `is_canceled` int(1) NOT NULL DEFAULT '0',
  PRIMARY KEY (`id`),
  UNIQUE KEY `datum` (`starts_at`)
) ENGINE=MyISAM AUTO_INCREMENT=250 DEFAULT CHARSET=utf8 COLLATE=utf8_czech_ci;
/*!40101 SET character_set_client = @saved_cs_client */;

--
-- Dumping data for table `concerts`
--

LOCK TABLES `concerts` WRITE;
/*!40000 ALTER TABLE `concerts` DISABLE KEYS */;
INSERT INTO `concerts` VALUES (59,'2008-08-29 18:00:00','+ T.H.R.',44,0),(61,'2008-10-02 20:00:00','+ Stop-time',30,0),(62,'2008-09-26 20:00:00','+ Bluesbreakers Václava Filky',46,0),(63,'2008-12-18 20:00:00','Blues pod stromeček - vánoční koncert plzeňského bluesového podhoubí',38,0),(64,'2008-12-17 21:00:00','No Exit',47,0),(65,'2009-05-30 18:00:00','',50,0),(66,'2009-04-25 16:00:00','',7,1),(67,'2009-03-05 20:00:00','<ul>   <li><a href=\"http://bandzone.cz/dlouhejkour\">Dlouhej kouř</a> (Rakovník)</li>   <li> <a href=\"http://bandzone.cz/bluesbreakersvaclavafilky\">Bluesbreakers Václava Filky</a> (Cheb)</li>   <li>Rezatý Rakety (Plzeň) </li> </ul>',38,0),(68,'2009-05-23 15:00:00','Velmi kulturní odpoledne',48,1),(69,'2009-06-20 14:00:00','',49,0),(70,'2009-07-25 20:00:00','',39,0),(71,'2009-06-19 20:00:00','+ Blueset',51,1),(72,'2009-06-03 20:00:00','<ul>   <li><a href=\"http://www.jedubaby.cz\">Jedubaby</a> (Chlumčany)</li>   <li> <a href=\"http://bandzone.cz/bernardbluesband\">Bernard blues band</a> (Karlovy Vary)</li>   <li>Rezatý Rakety (Plzeň) </li> </ul>',38,0),(73,'2009-04-03 21:00:00','+ Nadoraz',52,0),(74,'2009-05-15 20:00:00','+ Nadoraz',53,0),(75,'2009-09-18 20:00:00','+ Dlouhej kouř',47,1),(76,'2009-09-19 14:00:00','Na Ledovec! + Pocket Elephants',48,0),(77,'2009-10-07 20:00:00','<ul>   <li><a href=\"http://bandzone.cz/bluezebra3\">Blue Zebra 3</a> (Plzeň)</li>   <li>  <a href=\"http://bandzone.cz/thefollowers\">The Followers</a> (Rakovník)</li>   <li> Rezatý Rakety (Plzeň) </li> </ul>',38,0),(78,'2009-11-04 20:00:00','<ul>   <li><a href=\"http://bandzone.cz/hendrixfriends\">Hendrix Friends</a> (Praha)</li>   <li> <a href=\"http://bandzone.cz/bernardbluesband\">Bernard Blues Band</a> (Karlovy Vary)</li>   <li>Rezatý Rakety (Plzeň) </li> </ul>',38,0),(79,'2009-07-01 20:00:00','+ Blue Zebra 3',54,0),(80,'2009-08-29 18:00:00','',55,0),(81,'2010-06-05 20:00:00','',50,0),(82,'2009-12-02 20:00:00','<ul>   <li><a href=\"http://bandzone.cz/bluezebra3\">Blue Zebra 3</a> (Plzeň)</li>   <li><a href=\"http://bandzone.cz/stoptime\">Stop Time Trio</a> (Plzeň)</li>   <li>Rezatý Rakety (Plzeň) <em>+ křest live CD RR </em></li> </ul>',38,0),(83,'2010-01-13 20:00:00','<ul>   <li><a href=\"http://bandzone.cz/pocketelephants\">Pocket Elephants</a> (Plzeň)</li>   <li> <a href=\"http://bandzone.cz/nucenyvysek\">Nucený výsek</a> (Kadaň)</li>   <li>Rezatý Rakety (Plzeň) </li> </ul>',38,0),(84,'2010-02-03 20:00:00','<ul>   <li><a href=\"http://bandzone.cz/bluespodpsa\">Blues Pod psa</a> (Praha)</li>   <li>Old School Band (Plzeň)</li>   <li>Rezatý Rakety (Plzeň) </li> </ul>',38,0),(85,'2010-03-04 20:00:00','<ul>   <li><a href=\"http://bandzone.cz/dlouhejkour\">Dlouhej kouř</a> (Rakovník)</li>   <li><a href=\"http://bandzone.cz/blueset\">Blueset</a> (České Budějovice)</li>   <li>Rezatý Rakety (Plzeň)</li> </ul>',38,0),(86,'2010-01-14 20:00:00','+ Blues Pod psa',56,0),(87,'2010-09-24 20:00:00','',13,0),(88,'2010-04-01 20:00:00','<ul>   <li><a href=\"http://manillajoe.wz.cz/\">Manilla Joe </a>(České Budějovice)</li>   <li> Old School Band  (Plzeň)</li>   <li><a href=\"http://bandzone.cz/stoptime\">Stop Time Trio</a> (Plzeň) </li> </ul>',38,0),(89,'2010-05-05 20:00:00','<ul>   <li><a href=\"http://bandzone.cz/bernardbluesband\">Bernard Blues Band</a> (Karlovy Vary)</li>   <li><a href=\"http://bandzone.cz/thekingsizeboogiemen\">The Kingsize Boogiemen</a> (Praha)</li>   <li>Rezatý Rakety (Plzeň) </li> </ul>',38,0),(90,'2010-06-02 20:00:00','<ul>   <li><a href=\"http://bandzone.cz/oldculture\">Old Culture</a> (Tábor)</li>   <li> <a href=\"http://bandzone.cz/nadorazrock\">Nadoraz Rock</a> (Kralovice)</li>   <li> Rezatý Rakety (Plzeň) </li> </ul>',38,0),(91,'2010-04-27 20:00:00','+ Dlouhej kouř',57,0),(92,'2010-04-24 15:40:00','',7,0),(93,'2010-05-07 19:30:00','+ Bernard Blues Band',58,0),(94,'2010-05-08 20:00:00','',59,1),(95,'2010-07-09 20:00:00','',60,0),(96,'2010-05-08 19:30:00','',61,0),(97,'2010-07-05 14:00:00','Rock for J.K. + Artur, May Day, Mash, Nadoraz, Playback ',62,0),(98,'2010-09-15 20:00:00','<ul>   <li><a href=\"http://bandzone.cz/somethingreal\">Something Real</a> (Praha)</li>   <li><a href=\"http://www.jedubaby.cz\">Jedubaby</a> (Chlumčany)</li>    <li>Rezatý Rakety (Plzeň)</li> </ul>',38,0),(99,'2010-10-06 20:00:00','<ul><li><a href=\"http://rockers.own.cz/\">The Rockers</a> (Praha)</li><li>Rezatý Rakety (Plzeň)</li> </ul>',38,0),(100,'2010-11-03 20:00:00','<ul><li><a href=\"http://www.mrakoplas.cz\">Mrakoplaš</a> (Praha)</li><li>Rezatý Rakety (Plzeň)</li><li> <a href=\"http://bandzone.cz/bernardbluesband\">Bernard blues band</a> (Karlovy Vary)</li></ul>',38,0),(101,'2010-12-01 20:00:00','<ul>   <li><a href=\"http://bandzone.cz/bluezebra3\">Blue Zebra 3</a> (Plzeň)</li>   <li>Old School Band (Plzeň)</li>   <li>Rezatý Rakety (Plzeň) </li> </ul>',38,0),(102,'2010-09-01 20:00:00','',61,0),(103,'2011-01-12 20:00:00','<ul><li><a href=\"http://bandzone.cz/bluespodpsa\">Blues pod psa</a> (Praha)</li><li> V.I.B. - Jimi Hendrix inspirations (Praha) </li><li>Rezatý Rakety (Plzeň)</li></ul>',38,0),(104,'2011-02-02 20:00:00','<ul><li><a href=\"http://www.manillajoe.wz.cz\">Manilla Joe</a> (České Budějovice)</li><li> Čtvrt na osm (Ledce u Plzně)</li></ul>',38,0),(105,'2011-03-02 20:00:00','<ul><li><a href=\"http://bandzone.cz/dlouhejkour\">Dlouhej kouř</a> (Rakovník)</li><li><a href=\"http://bandzone.cz/message\">Message</a> (Praha)</li><li>Rezatý Rakety (Plzeň)</li></ul>',38,0),(106,'2011-04-06 20:00:00','<ul><li>Stoker One Man Band (Chrudim)</li><li><a href=\"http://bandzone.cz/thebluesters\">The Blues Pace</a> (Tábor) </li><li>Rezatý Rakety (Plzeň)</li></ul>',38,0),(107,'2011-05-04 20:00:00','<ul><li><a href=\"http://www.hromosvody.net/6602/yardys-band/\">Yardy\'s band (Cheb)</a></li><li>Kam běžíte ?! Akustic Band</li><li>Rezatý Rakety</li></ul>',38,0),(108,'2011-06-01 20:00:00','Křest CD',38,0),(109,'2011-06-04 20:00:00','',50,0),(110,'2011-07-05 15:00:00','Rock for J.K. ',62,0),(111,'2011-09-13 20:00:00','<ul><li><a href=\"http://www.svitky.wz.cz/\">Svitky</a></li><li>Old School Band</li><li>Rezatý Rakety</li></ul>',38,0),(112,'2011-10-05 20:00:00','<ul>   <li><a href=\"http://www.facebook.com/pages/Electric-Blue/128013539323\">Electric Blue</a></li>   <li>Rezatý Rakety </li> </ul>',38,0),(113,'2011-11-02 20:00:00','<ul><li><a href=\"http://bandzone.cz/bluezebra3\">Blue Zebra 3</a></li><li><a href=\"http://bandzone.cz/message\">Message</a></li><li>Rezatý Rakety</li></ul>',38,0),(114,'2011-12-15 20:00:00','<ul><li>Message</li><li>Bluesvar</li></ul>',63,0),(115,'2011-12-07 20:00:00','<ul><li><a href=\"http://bandzone.cz/thebluesters\">Blues Pace</a></li><li><a href=\"http://bandzone.cz/dlouhejkour\">Dlouhej kouř</a></li><li>Rezatý Rakety</li></ul>',38,0),(117,'2012-01-11 20:00:00','<ul><li>Bluesvar (Praha)</li><li>Greyhound (Plzeň)</li><li>Rezatý Rakety (Plzeň)</li></ul>',38,0),(118,'2012-02-02 20:00:00','<ul><li>Old School Band (Plzeň)</li><li><a href=\"http://bandzone.cz/blackbag\">Black Bag (Praha)</a></li><li>Rezatý Rakety (Plzeň)</li></ul>',38,0),(119,'2012-03-07 20:00:00','<ul><li><a href=\"http://www.mrakoplas.cz\">Mrakoplaš (Praha)</a></li><li>Rezatý Rakety (Plzeň)</li></ul>',38,0),(120,'2012-04-05 20:00:00','<ul><li><a href=\"http://bandzone.cz/kusblues\">Kus Blues (Plzeň)</a></li><li><a href=\"http://strasidelny.cz/\">Strašidelný Electric Band (Praha)</a></li><li>Rezatý Rakety (Plzeň)</li></ul>',38,0),(121,'2012-05-02 20:00:00','<ul><li>Stoker One Man Band</li><li>Bernard Blues Band</li><li>Rezatý Rakety</li></ul>',38,0),(122,'2012-06-06 20:00:00','<ul>   <li> <a href=\"http://www.mordorsgang.net/\">The Mordors Gang</a></li>   <li><a href=\"http://bandzone.cz/bluezebra3\">Blue Zebra 3</a></li>   <li>Rezatý Rakety</li> </ul>',38,0),(123,'2012-03-20 20:00:00','<b>Pražská trojka (z blues):</b><ul><li><a href=\"http://www.svitky.wz.cz/\">Svitky (www.svitky.wz.cz)</a></li><li>Rezatý Rakety</li><li><a href=\"http://strasidelny.cz\">Strašidelný elektrik band</a></li>',65,0),(124,'2012-07-05 16:00:00','',62,0),(125,'2012-02-03 20:00:00','Flaxa',47,0),(126,'2012-05-19 18:00:00','Velmi K.O.',48,0),(127,'2012-08-11 18:00:00','',66,0),(128,'2012-09-12 20:00:00','<ul><li>Jedubaby (Chlumčany)</li><li>Proo-one (Karlovy Vary)</li><li>Rezatý Rakety</li></ul>',38,0),(129,'2012-10-03 20:00:00','<ul><li>Panelákoví Fotři</li><li>Message</li><li>Rezatý Rakety</li></ul>',38,0),(130,'2012-11-07 20:00:00','<ul><li>Bluesvar (Praha)</li><li>Dlouhej kouř (Rakovník)</li><li>Rezatý Rakety</li></ul>',38,0),(131,'2012-12-05 20:00:00','<ul><li>Oni</li><li>The Mordors Gang</li><li>Rezatý Rakety</li></ul>',38,0),(132,'2012-08-18 20:00:00','',67,1),(133,'2012-08-18 14:00:00','',68,0),(134,'2012-08-17 20:00:00','+ Paheyl',47,0),(135,'2012-09-14 20:00:00','+ Blue Zebra 3',69,0),(136,'2012-10-25 20:00:00','<b>Vyrobeno v Plzni</b></br> + Blue Zebra 3',70,0),(137,'2012-10-13 20:00:00','<b>Holy George will go to the half of century</b><br><ul><li>Fobie</li><li>Maelström</li><li>Artur</li><li>Flaxa</li><li>Nadoraz</li><li>Ali Bej</li></ul>',71,0),(138,'2012-09-21 20:00:00','+ Hardox (Most)',72,0),(139,'2012-11-28 20:30:00','+ Message<br> + Bluesvar',63,0),(140,'2013-01-16 20:00:00','<ul><li>‎4 bristols</li><li>The Blues Pace</li><li>Rezatý Rakety</li></ul>',38,0),(141,'2013-02-06 20:00:00','<ul><li>Nonsen (Praha)</li><li>Night Fiction (Praha)</li><li>Rezatý Rakety</li></ul>',38,0),(142,'2013-03-06 20:00:00','<ul><li>Strašidelný elektrik band (Praha)</li><li>Bernard blues band (Karlovy Vary)</li><li>Rezatý Rakety</li></ul>',38,0),(143,'2013-04-03 20:00:00','<ul><li>Haha bimbi (Plzeň)</li><li>Old School band (Plzeň)</li><li>Rezatý Rakety</li></ul>',38,0),(144,'2013-05-01 20:00:00','<ul><li>Film Blues Band</li><li>Luxus</li><li>Rezatý Rakety</li></ul>',38,0),(145,'2013-06-05 20:00:00','<ul><li>Mrakoplaš</li><li>Petruška Hapková & Band</li><li>Rezatý Rakety</li></ul>',38,0),(146,'2012-11-02 20:00:00','<b>Vyrobeno v Plzni</b></br> + Blue Zebra 3',47,0),(147,'2012-11-04 20:00:00','<b>Noc s Karlem</b><br> + ČINNA ',73,0),(148,'2013-02-01 20:00:00','+ Garage',74,1),(149,'2013-01-19 20:00:00','Noc s Karlem 2 + Blue Zebra',75,0),(150,'2013-04-19 20:00:00','',76,1),(151,'2013-05-17 21:00:00','3. Muzejní noc GFJ ',77,0),(152,'2013-05-15 20:00:00','kontejner Showpoint CZ',78,0),(153,'2013-09-11 20:00:00','<ul><li>Hostee</li><li>Pan Cicvárek, ovčí člověk</li><li>Rezatý Rakety</li></ul>',38,0),(154,'2013-10-02 20:00:00','<ul><li>Aftersix</li><li>Blue Zebra 3</li><li>Rezatý Rakety</li></ul>',38,0),(155,'2013-11-06 20:00:00','<ul><li>Rezatý Rakety</li><li>Dlouhej kouř</li><li>The Bodytalks</li></ul>',38,0),(156,'2013-12-04 20:00:00','<ul>\r\n<li>Panelákoví fotři</li>\r\n<li>Nezahráli</li>\r\n<li>Rezatý Rakety</li>\r\n</ul>',38,0),(157,'2014-01-15 20:00:00','<ul>\r\n<li>Blues Pace</li>\r\n<li>Bernard Blues Band</li>\r\n<li>Rezatý Rakety</li>\r\n</ul>',38,0),(158,'2014-02-05 20:00:00','<ul>\r\n<li>Sunday4</li>\r\n<li>The Blbs</li>\r\n<li>Rezatý Rakety</li>\r\n</ul>',38,0),(159,'2014-03-05 20:00:00','<ul>\r\n<li>Kočku do kotle</li>\r\n<li>Black bag</li>\r\n\r\n<li>Rezatý Rakety</li>\r\n</ul>',38,0),(160,'2014-04-02 20:00:00','<ul>\r\n<li>Zo-o-ya</li>\r\n<li>Future Sailors</li>\r\n<li>Rezatý Rakety</li>\r\n</ul>',38,0),(161,'2014-05-07 20:00:00','<ul><li>Old Culture</li><li>Jedubaby</li>\r\n<li>Rezatý Rakety</li></ul>',38,0),(162,'2014-06-04 20:00:00','<ul>\r\n<li>Slunovratovy paprsky</li>\r\n<li>Fousovo surikata</li>\r\n<li>Rezatý Rakety</li>\r\n</ul>',38,0),(163,'2014-01-18 20:00:00','+ Oni',79,0),(164,'2014-02-13 20:00:00','+ Hostee',80,0),(165,'2014-05-26 20:00:00','Klánovický svařák',81,0),(166,'2014-04-26 20:00:00','+ Oni',79,0),(167,'2014-02-28 20:00:00','',82,0),(168,'2014-03-01 20:00:00','',83,0),(169,'2014-06-14 14:00:00','Chebské dvorky',84,0),(170,'2014-07-05 15:00:00','',62,0),(171,'2014-09-17 20:00:00','<ul>\r\n<li>Trio P.E.S.</li>\r\n<li>Dlouhej kouř</li>\r\n<li>Rezatý Rakety</li>\r\n</ul>',38,0),(172,'2014-10-01 20:00:00','<ul>\r\n<li>Message</li>\r\n<li>Bad Stone</li>\r\n<li>Rezatý Rakety</li>\r\n</ul>',38,0),(173,'2014-11-05 20:00:00','<ul>\r\n<li>Panelákoví fotři</li>\r\n<li>Fousovo surikata</li>\r\n<li>Rezatý Rakety</li>\r\n</ul>',38,0),(175,'2014-12-03 20:00:00','<ul>\r\n<li>Haha Bimbi</li>\r\n<li>Rezatý Rakety</li>\r\n<li>Blues klan</li>\r\n</ul>',38,0),(176,'2014-08-30 15:00:00','<ul>\r\n<li>Bluesberry</li>\r\n<li>Blues Klan</li>\r\n<li>Tango Jazz Band</li>\r\n<li>Nová doba</li>\r\n<li>K+R</li>\r\n</ul>',81,0),(177,'2014-07-12 20:00:00','Svatba - soukromá akce',85,0),(178,'2014-09-05 20:00:00','',86,0),(179,'2014-09-26 20:00:00','+ Kočku do kotle',87,0),(185,'2015-02-07 20:00:00','<ul>\r\n    <li><a href=\"http://www.rezatyrakety.cz/\">Rezatý Rakety</a></li>\r\n    <li><a href=\"http://bandzone.cz/zooya\">Zo-o-ya</a></li>\r\n    <li><a href=\"http://bandzone.cz/oni\">Oni</a> </li>\r\n</ul>',38,0),(186,'2015-03-14 20:00:00','<ul>\r\n    <li>Libý Květoň</li>\r\n    <li>Pan Cicvárek, ovčí člověk</li>\r\n    <li>Rezatý Rakety</li>\r\n</ul>',38,0),(195,'2015-04-04 20:00:00','<ul>\r\n    <li>Strašidelný elektrik band</li>\r\n    <li>Stoker One Man Band</li>\r\n    <li>Rezatý Rakety</li>\r\n</ul>',38,0),(189,'2015-06-06 20:00:00','<ul>\r\n	<li>Chuť</li>\r\n	<li>Rezatý Rakety</li>\r\n	<li>Kočku do kotle</li>\r\n</ul>',38,0),(192,'2015-06-13 20:00:00','<ul><li>Pororoca</li></ul>',88,0),(193,'2015-05-16 20:00:00','Pouť',83,0),(194,'2015-06-05 20:00:00','',89,0),(196,'2015-05-16 16:00:00','Velmi KO',48,0),(197,'2015-07-11 15:00:00','Festival <b>Máme maso, přilož kytarou</b>',90,0),(198,'2015-07-01 15:30:00','<b>25. výročí FAV</b>',91,0),(199,'2015-07-15 20:00:00','<ul><li>Kočku do kotle</li></ul>',92,0),(200,'2016-05-28 20:00:00','<ul><li>Blue Zebra</li><li>Hostee</li></ul>',73,0),(201,'2016-07-16 19:00:00','',93,0),(202,'2016-09-03 20:00:00','<ul>\r\n<li>Kočku do kotle</li>\r\n</ul>',94,1),(203,'2016-09-23 20:00:00','<ul>\r\n<li>Paheyl</li>\r\n<li>Way to</li>\r\n<li>Laik</li>\r\n</ul>',95,0),(204,'2016-10-07 20:00:00','<ul>\r\n<li>Kočku do kotle</li>\r\n</ul>',87,0),(205,'2017-06-24 17:00:00','Festival <b>Máme maso, přilož kytarou</b>',90,1),(206,'2017-03-24 20:00:00','',96,0),(207,'2018-06-23 17:15:00','',97,0),(208,'2018-05-26 15:00:00','',98,0),(209,'2018-12-07 20:00:00','<ul><li>Katana</li><li>Flaxa</li><li>Tender Fury</li><li>Zlo z Jihu</li><li>Hostee</li><li>Until the End</li><li>Ženeveš</li><ul>',99,0),(210,'2019-04-13 20:00:00','Barcamp after party',100,0),(211,'2019-11-16 20:00:00','',96,0),(212,'2019-07-21 20:00:00','',101,1),(213,'2019-10-09 20:00:00','',102,0),(214,'2021-06-12 17:00:00','Festival odpadních vod',103,0),(215,'2021-08-24 18:15:00','Festival na ulici',104,0),(216,'2021-07-05 20:00:00','+ Hudba Praha',105,0),(217,'2021-09-11 20:00:00','',106,0),(218,'2021-08-14 20:00:00','',107,0),(219,'2021-10-02 20:00:00','',108,0),(220,'2022-03-19 20:00:00','',109,0),(221,'2022-05-13 20:00:00','',103,0),(222,'2022-07-02 20:00:00','',105,0),(223,'2022-08-21 16:45:00','Festival Na Ulici',110,0),(226,'2023-04-01 20:00:00','',96,0),(227,'2023-06-17 20:00:00','Slavnosti sedřené kůže',96,0),(228,'2023-01-21 20:00:00','',111,0),(229,'2023-02-11 20:00:00','+ Hi-Fly',112,0),(230,'2023-03-10 20:00:00','',113,0),(231,'2023-05-13 20:00:00','Festival odpadních vod',103,0),(232,'2023-05-20 20:00:00','',114,0),(233,'2023-07-15 20:00:00','',115,0),(234,'2023-10-28 20:00:00','',96,0),(235,'2023-08-21 16:45:00','Festival na ulici',110,0),(237,'2024-06-22 21:15:00','Festival Sedřené kůže',96,1),(239,'2024-03-15 20:00:00','+ Fousova Surikata',102,0),(240,'2024-12-07 20:00:00','',96,0),(241,'2024-09-27 19:30:00','Festival Odpadních Vod',112,0),(242,'2024-11-15 20:00:00','',102,1),(244,'2026-06-20 14:00:00','Radost, Permon balet superstar, Yamabushi, Pan Cicvárek ovčí člověk',183,0),(245,'2026-06-27 20:00:00','Antabus, Bohyně z Volyně, Neverending light, Wundrbaara',184,0),(246,'2026-08-08 20:00:00','+ Už jsme doma',185,0),(247,'2027-03-26 20:00:00','',96,0),(248,'2027-06-19 20:00:00','Slavnosti sedřené kůže',96,0),(249,'2026-12-19 20:00:00','+ End of Colours',103,1);
/*!40000 ALTER TABLE `concerts` ENABLE KEYS */;
UNLOCK TABLES;

--
-- Temporary table structure for view `concerts_view`
--

DROP TABLE IF EXISTS `concerts_view`;
/*!50001 DROP VIEW IF EXISTS `concerts_view`*/;
SET @saved_cs_client     = @@character_set_client;
SET character_set_client = utf8;
/*!50001 CREATE TABLE `concerts_view` (
  `id` tinyint NOT NULL,
  `starts_at` tinyint NOT NULL,
  `date` tinyint NOT NULL,
  `note` tinyint NOT NULL,
  `is_canceled` tinyint NOT NULL,
  `club_name` tinyint NOT NULL,
  `street` tinyint NOT NULL,
  `city` tinyint NOT NULL,
  `website` tinyint NOT NULL,
  `gps` tinyint NOT NULL
) ENGINE=MyISAM */;
SET character_set_client = @saved_cs_client;

--
-- Table structure for table `schema_migrations`
--

DROP TABLE IF EXISTS `schema_migrations`;
/*!40101 SET @saved_cs_client     = @@character_set_client */;
/*!40101 SET character_set_client = utf8 */;
CREATE TABLE `schema_migrations` (
  `version` varchar(255) NOT NULL,
  `applied_at` datetime NOT NULL,
  PRIMARY KEY (`version`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8;
/*!40101 SET character_set_client = @saved_cs_client */;

--
-- Dumping data for table `schema_migrations`
--

LOCK TABLES `schema_migrations` WRITE;
/*!40000 ALTER TABLE `schema_migrations` DISABLE KEYS */;
INSERT INTO `schema_migrations` VALUES ('001_remove_blog_ciselnik_foto','2026-12-17 18:05:26'),('002_remove_unused','2026-12-17 18:05:26'),('003_english_table_names','2026-12-17 18:05:27'),('004_english_column_names','2026-12-17 18:05:27'),('005_club_is_active','2026-12-17 18:05:27'),('006_remove_concerts_before_2008_08','2026-12-17 18:05:27'),('007_remove_club_note','2026-12-17 18:05:27'),('008_show_canceled_upcoming','2026-12-17 18:08:54'),('009_fix_club_typos','2026-12-17 18:25:42'),('010_fix_typos','2026-12-17 18:36:10');
/*!40000 ALTER TABLE `schema_migrations` ENABLE KEYS */;
UNLOCK TABLES;

--
-- Final view structure for view `concerts_view`
--

/*!50001 DROP TABLE IF EXISTS `concerts_view`*/;
/*!50001 DROP VIEW IF EXISTS `concerts_view`*/;
/*!50001 SET @saved_cs_client          = @@character_set_client */;
/*!50001 SET @saved_cs_results         = @@character_set_results */;
/*!50001 SET @saved_col_connection     = @@collation_connection */;
/*!50001 SET character_set_client      = utf8 */;
/*!50001 SET character_set_results     = utf8 */;
/*!50001 SET collation_connection      = utf8_general_ci */;
/*!50001 CREATE ALGORITHM=UNDEFINED */
/*!50013 SQL SECURITY DEFINER */
/*!50001 VIEW `concerts_view` AS select `c`.`id` AS `id`,`c`.`starts_at` AS `starts_at`,unix_timestamp(`c`.`starts_at`) AS `date`,`c`.`note` AS `note`,`c`.`is_canceled` AS `is_canceled`,`k`.`name` AS `club_name`,`k`.`street` AS `street`,`k`.`city` AS `city`,`k`.`website` AS `website`,`k`.`gps` AS `gps` from (`concerts` `c` join `clubs` `k` on((`c`.`club_id` = `k`.`id`))) order by `c`.`starts_at` desc */;
/*!50001 SET character_set_client      = @saved_cs_client */;
/*!50001 SET character_set_results     = @saved_cs_results */;
/*!50001 SET collation_connection      = @saved_col_connection */;
/*!40103 SET TIME_ZONE=@OLD_TIME_ZONE */;

/*!40101 SET SQL_MODE=@OLD_SQL_MODE */;
/*!40014 SET FOREIGN_KEY_CHECKS=@OLD_FOREIGN_KEY_CHECKS */;
/*!40014 SET UNIQUE_CHECKS=@OLD_UNIQUE_CHECKS */;
/*!40101 SET CHARACTER_SET_CLIENT=@OLD_CHARACTER_SET_CLIENT */;
/*!40101 SET CHARACTER_SET_RESULTS=@OLD_CHARACTER_SET_RESULTS */;
/*!40101 SET COLLATION_CONNECTION=@OLD_COLLATION_CONNECTION */;
/*!40111 SET SQL_NOTES=@OLD_SQL_NOTES */;

-- Dump completed

-- 011_booking: tabulky bookingu (prázdné; data nahrává booking/ přes `npm run push`)
CREATE TABLE `booking_imports` (
    `id` int(11) NOT NULL AUTO_INCREMENT,
    `started_at` datetime NOT NULL,
    `finished_at` datetime DEFAULT NULL,
    `status` varchar(16) COLLATE utf8_czech_ci NOT NULL DEFAULT 'running',
    `places` int(11) NOT NULL DEFAULT 0,
    `meta` mediumtext COLLATE utf8_czech_ci NOT NULL,
    PRIMARY KEY (`id`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8 COLLATE=utf8_czech_ci;

CREATE TABLE `booking_places` (
    `place_key` varchar(191) COLLATE utf8_czech_ci NOT NULL,
    `kind` varchar(10) COLLATE utf8_czech_ci NOT NULL,
    `name` varchar(255) COLLATE utf8_czech_ci NOT NULL,
    `city` varchar(255) COLLATE utf8_czech_ci NOT NULL DEFAULT '',
    `region` varchar(64) COLLATE utf8_czech_ci NOT NULL DEFAULT '',
    `lat` decimal(9,6) DEFAULT NULL,
    `lng` decimal(9,6) DEFAULT NULL,
    `data` mediumtext COLLATE utf8_czech_ci NOT NULL,
    `import_id` int(11) NOT NULL,
    PRIMARY KEY (`place_key`),
    KEY `kind` (`kind`),
    KEY `import_id` (`import_id`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8 COLLATE=utf8_czech_ci;

CREATE TABLE `booking_outreach` (
    `place_key` varchar(191) COLLATE utf8_czech_ci NOT NULL,
    `status` varchar(16) COLLATE utf8_czech_ci NOT NULL DEFAULT 'todo',
    `name` varchar(255) COLLATE utf8_czech_ci NOT NULL DEFAULT '',
    `city` varchar(255) COLLATE utf8_czech_ci NOT NULL DEFAULT '',
    `start` date DEFAULT NULL,
    `mail_to` varchar(255) COLLATE utf8_czech_ci DEFAULT NULL,
    `mail_skip` varchar(255) COLLATE utf8_czech_ci DEFAULT NULL,
    `mail_kde` varchar(255) COLLATE utf8_czech_ci DEFAULT NULL,
    `found` mediumtext COLLATE utf8_czech_ci,
    `updated_at` datetime NOT NULL,
    `updated_by` varchar(64) COLLATE utf8_czech_ci DEFAULT NULL,
    PRIMARY KEY (`place_key`),
    KEY `status` (`status`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8 COLLATE=utf8_czech_ci;

CREATE TABLE `booking_contacts` (
    `id` varchar(32) COLLATE utf8_czech_ci NOT NULL,
    `place_key` varchar(191) COLLATE utf8_czech_ci NOT NULL,
    `d` date NOT NULL,
    `how` varchar(16) COLLATE utf8_czech_ci NOT NULL,
    `who` varchar(255) COLLATE utf8_czech_ci DEFAULT NULL,
    `note` text COLLATE utf8_czech_ci,
    `created_at` datetime NOT NULL,
    `created_by` varchar(64) COLLATE utf8_czech_ci DEFAULT NULL,
    PRIMARY KEY (`id`),
    KEY `place_key` (`place_key`, `d`),
    CONSTRAINT `booking_contacts_outreach` FOREIGN KEY (`place_key`)
        REFERENCES `booking_outreach` (`place_key`) ON DELETE CASCADE ON UPDATE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8 COLLATE=utf8_czech_ci;

CREATE TABLE `booking_club_links` (
    `place_key` varchar(191) COLLATE utf8_czech_ci NOT NULL,
    `club_id` int(11) NOT NULL,
    `created_at` datetime NOT NULL,
    `created_by` varchar(64) COLLATE utf8_czech_ci DEFAULT NULL,
    PRIMARY KEY (`place_key`),
    KEY `club_id` (`club_id`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8 COLLATE=utf8_czech_ci;

CREATE TABLE `booking_emails` (
    `place_key` varchar(191) COLLATE utf8_czech_ci NOT NULL,
    `email` varchar(255) COLLATE utf8_czech_ci NOT NULL,
    `updated_at` datetime NOT NULL,
    `updated_by` varchar(64) COLLATE utf8_czech_ci DEFAULT NULL,
    PRIMARY KEY (`place_key`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8 COLLATE=utf8_czech_ci;

CREATE TABLE `booking_settings` (
    `name` varchar(64) COLLATE utf8_czech_ci NOT NULL,
    `value` mediumtext COLLATE utf8_czech_ci NOT NULL,
    `updated_at` datetime NOT NULL,
    `updated_by` varchar(64) COLLATE utf8_czech_ci DEFAULT NULL,
    PRIMARY KEY (`name`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8 COLLATE=utf8_czech_ci;

INSERT INTO `schema_migrations` VALUES ('011_booking','2026-12-17 20:00:00');
