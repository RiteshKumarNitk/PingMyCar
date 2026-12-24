-- Predefined messages: admin-managed categories and messages replace free
-- text for the visitor's first message, owner replies and visitor follow-ups.
--
-- Additive only: three new enums, three new tables, two nullable columns.
-- No existing row is changed or deleted. Existing conversations keep their
-- `reason` and their free-text messages.
--
-- Data: inserts the starting categories and messages (lib/templates/defaults.ts,
-- same ids). Admins edit them afterwards in /admin/categories.

-- CreateEnum
CREATE TYPE "CategoryUse" AS ENUM ('CONTACT', 'OWNER_REPLY', 'VISITOR_REPLY');

-- CreateEnum
CREATE TYPE "TemplatePriority" AS ENUM ('NORMAL', 'HIGH', 'EMERGENCY');

-- CreateEnum
CREATE TYPE "OwnerContactSwitch" AS ENUM ('PARKING', 'VEHICLE_ISSUES', 'DAMAGE', 'EMERGENCY', 'ALWAYS');

-- AlterTable
ALTER TABLE "Conversation" ADD COLUMN     "categoryId" TEXT;

-- AlterTable
ALTER TABLE "Message" ADD COLUMN     "templateId" TEXT;

-- CreateTable
CREATE TABLE "NotificationCategory" (
    "id" TEXT NOT NULL,
    "use" "CategoryUse" NOT NULL DEFAULT 'CONTACT',
    "name" TEXT NOT NULL,
    "description" TEXT,
    "icon" TEXT NOT NULL,
    "color" TEXT NOT NULL,
    "priority" "TemplatePriority" NOT NULL DEFAULT 'NORMAL',
    "ownerSwitch" "OwnerContactSwitch" NOT NULL DEFAULT 'ALWAYS',
    "reasonCode" "ContactReason" NOT NULL DEFAULT 'OTHER',
    "enabled" BOOLEAN NOT NULL DEFAULT true,
    "sortOrder" INTEGER NOT NULL DEFAULT 0,
    "deletedAt" TIMESTAMP(3),
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "NotificationCategory_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "NotificationMessageTemplate" (
    "id" TEXT NOT NULL,
    "categoryId" TEXT NOT NULL,
    "text" TEXT NOT NULL,
    "enabled" BOOLEAN NOT NULL DEFAULT true,
    "priority" "TemplatePriority",
    "sortOrder" INTEGER NOT NULL DEFAULT 0,
    "cooldownMinutes" INTEGER NOT NULL DEFAULT 0,
    "deletedAt" TIMESTAMP(3),
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "NotificationMessageTemplate_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "NotificationHistory" (
    "id" TEXT NOT NULL,
    "vehicleId" TEXT,
    "conversationId" TEXT,
    "categoryId" TEXT,
    "templateId" TEXT,
    "senderType" "SenderType" NOT NULL,
    "categoryName" TEXT NOT NULL,
    "messageText" TEXT NOT NULL,
    "priority" "TemplatePriority" NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "NotificationHistory_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE INDEX "NotificationCategory_use_deletedAt_sortOrder_idx" ON "NotificationCategory"("use", "deletedAt", "sortOrder");

-- CreateIndex
CREATE INDEX "NotificationMessageTemplate_categoryId_deletedAt_sortOrder_idx" ON "NotificationMessageTemplate"("categoryId", "deletedAt", "sortOrder");

-- CreateIndex
CREATE INDEX "NotificationHistory_vehicleId_templateId_createdAt_idx" ON "NotificationHistory"("vehicleId", "templateId", "createdAt");

-- CreateIndex
CREATE INDEX "NotificationHistory_conversationId_createdAt_idx" ON "NotificationHistory"("conversationId", "createdAt");

-- CreateIndex
CREATE INDEX "NotificationHistory_createdAt_idx" ON "NotificationHistory"("createdAt");

-- CreateIndex
CREATE INDEX "Conversation_categoryId_idx" ON "Conversation"("categoryId");

-- CreateIndex
CREATE INDEX "Message_templateId_idx" ON "Message"("templateId");

-- AddForeignKey
ALTER TABLE "Conversation" ADD CONSTRAINT "Conversation_categoryId_fkey" FOREIGN KEY ("categoryId") REFERENCES "NotificationCategory"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "Message" ADD CONSTRAINT "Message_templateId_fkey" FOREIGN KEY ("templateId") REFERENCES "NotificationMessageTemplate"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "NotificationMessageTemplate" ADD CONSTRAINT "NotificationMessageTemplate_categoryId_fkey" FOREIGN KEY ("categoryId") REFERENCES "NotificationCategory"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "NotificationHistory" ADD CONSTRAINT "NotificationHistory_vehicleId_fkey" FOREIGN KEY ("vehicleId") REFERENCES "Vehicle"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "NotificationHistory" ADD CONSTRAINT "NotificationHistory_conversationId_fkey" FOREIGN KEY ("conversationId") REFERENCES "Conversation"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "NotificationHistory" ADD CONSTRAINT "NotificationHistory_categoryId_fkey" FOREIGN KEY ("categoryId") REFERENCES "NotificationCategory"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "NotificationHistory" ADD CONSTRAINT "NotificationHistory_templateId_fkey" FOREIGN KEY ("templateId") REFERENCES "NotificationMessageTemplate"("id") ON DELETE SET NULL ON UPDATE CASCADE;


-- Starting categories and messages (lib/templates/defaults.ts).
INSERT INTO "NotificationCategory" ("id","use","name","description","icon","color","priority","ownerSwitch","reasonCode","enabled","sortOrder","updatedAt") VALUES ('c0000000-0000-4000-8000-000000000001','CONTACT','Emergency','Urgent: the vehicle has to move now','siren','#DC2626','EMERGENCY','EMERGENCY','URGENT',true,10,CURRENT_TIMESTAMP);
INSERT INTO "NotificationMessageTemplate" ("id","categoryId","text","enabled","priority","sortOrder","cooldownMinutes","updatedAt") VALUES ('70000000-0000-4000-8000-000000000001','c0000000-0000-4000-8000-000000000001','Please move your car immediately.',true,NULL,10,2,CURRENT_TIMESTAMP);
INSERT INTO "NotificationMessageTemplate" ("id","categoryId","text","enabled","priority","sortOrder","cooldownMinutes","updatedAt") VALUES ('70000000-0000-4000-8000-000000000002','c0000000-0000-4000-8000-000000000001','Your vehicle is blocking emergency access.',true,NULL,20,2,CURRENT_TIMESTAMP);
INSERT INTO "NotificationMessageTemplate" ("id","categoryId","text","enabled","priority","sortOrder","cooldownMinutes","updatedAt") VALUES ('70000000-0000-4000-8000-000000000003','c0000000-0000-4000-8000-000000000001','Urgent vehicle movement required.',true,NULL,30,2,CURRENT_TIMESTAMP);
INSERT INTO "NotificationCategory" ("id","use","name","description","icon","color","priority","ownerSwitch","reasonCode","enabled","sortOrder","updatedAt") VALUES ('c0000000-0000-4000-8000-000000000002','CONTACT','Parking','Blocked in or parked in your space','parking','#2563EB','NORMAL','PARKING','MOVE_VEHICLE',true,20,CURRENT_TIMESTAMP);
INSERT INTO "NotificationMessageTemplate" ("id","categoryId","text","enabled","priority","sortOrder","cooldownMinutes","updatedAt") VALUES ('70000000-0000-4000-8000-000000000004','c0000000-0000-4000-8000-000000000002','Your car is blocking my vehicle.',true,NULL,10,5,CURRENT_TIMESTAMP);
INSERT INTO "NotificationMessageTemplate" ("id","categoryId","text","enabled","priority","sortOrder","cooldownMinutes","updatedAt") VALUES ('70000000-0000-4000-8000-000000000005','c0000000-0000-4000-8000-000000000002','Please adjust your parking.',true,NULL,20,5,CURRENT_TIMESTAMP);
INSERT INTO "NotificationMessageTemplate" ("id","categoryId","text","enabled","priority","sortOrder","cooldownMinutes","updatedAt") VALUES ('70000000-0000-4000-8000-000000000006','c0000000-0000-4000-8000-000000000002','Your vehicle is parked in my parking space.',true,NULL,30,5,CURRENT_TIMESTAMP);
INSERT INTO "NotificationCategory" ("id","use","name","description","icon","color","priority","ownerSwitch","reasonCode","enabled","sortOrder","updatedAt") VALUES ('c0000000-0000-4000-8000-000000000003','CONTACT','Lights and doors','Something was left on or open','lightbulb','#B45309','NORMAL','PARKING','LIGHTS_ON',true,30,CURRENT_TIMESTAMP);
INSERT INTO "NotificationMessageTemplate" ("id","categoryId","text","enabled","priority","sortOrder","cooldownMinutes","updatedAt") VALUES ('70000000-0000-4000-8000-000000000007','c0000000-0000-4000-8000-000000000003','Your vehicle''s lights are on.',true,NULL,10,15,CURRENT_TIMESTAMP);
INSERT INTO "NotificationMessageTemplate" ("id","categoryId","text","enabled","priority","sortOrder","cooldownMinutes","updatedAt") VALUES ('70000000-0000-4000-8000-000000000008','c0000000-0000-4000-8000-000000000003','A door or window of your vehicle is open.',true,NULL,20,15,CURRENT_TIMESTAMP);
INSERT INTO "NotificationMessageTemplate" ("id","categoryId","text","enabled","priority","sortOrder","cooldownMinutes","updatedAt") VALUES ('70000000-0000-4000-8000-000000000009','c0000000-0000-4000-8000-000000000003','Your vehicle''s alarm is going off.',true,NULL,30,10,CURRENT_TIMESTAMP);
INSERT INTO "NotificationCategory" ("id","use","name","description","icon","color","priority","ownerSwitch","reasonCode","enabled","sortOrder","updatedAt") VALUES ('c0000000-0000-4000-8000-000000000004','CONTACT','Vehicle issue','Something looks wrong with the vehicle','wrench','#0E7490','NORMAL','VEHICLE_ISSUES','VEHICLE_ISSUE',true,40,CURRENT_TIMESTAMP);
INSERT INTO "NotificationMessageTemplate" ("id","categoryId","text","enabled","priority","sortOrder","cooldownMinutes","updatedAt") VALUES ('70000000-0000-4000-8000-000000000010','c0000000-0000-4000-8000-000000000004','Your vehicle has a flat tyre.',true,NULL,10,30,CURRENT_TIMESTAMP);
INSERT INTO "NotificationMessageTemplate" ("id","categoryId","text","enabled","priority","sortOrder","cooldownMinutes","updatedAt") VALUES ('70000000-0000-4000-8000-000000000011','c0000000-0000-4000-8000-000000000004','Something is leaking from your vehicle.',true,NULL,20,30,CURRENT_TIMESTAMP);
INSERT INTO "NotificationMessageTemplate" ("id","categoryId","text","enabled","priority","sortOrder","cooldownMinutes","updatedAt") VALUES ('70000000-0000-4000-8000-000000000012','c0000000-0000-4000-8000-000000000004','Your vehicle may need attention.',true,NULL,30,30,CURRENT_TIMESTAMP);
INSERT INTO "NotificationCategory" ("id","use","name","description","icon","color","priority","ownerSwitch","reasonCode","enabled","sortOrder","updatedAt") VALUES ('c0000000-0000-4000-8000-000000000005','CONTACT','Damage','The vehicle was hit or damaged','alert','#C2410C','HIGH','DAMAGE','DAMAGE',true,50,CURRENT_TIMESTAMP);
INSERT INTO "NotificationMessageTemplate" ("id","categoryId","text","enabled","priority","sortOrder","cooldownMinutes","updatedAt") VALUES ('70000000-0000-4000-8000-000000000013','c0000000-0000-4000-8000-000000000005','Someone hit your vehicle while it was parked.',true,NULL,10,10,CURRENT_TIMESTAMP);
INSERT INTO "NotificationMessageTemplate" ("id","categoryId","text","enabled","priority","sortOrder","cooldownMinutes","updatedAt") VALUES ('70000000-0000-4000-8000-000000000014','c0000000-0000-4000-8000-000000000005','Your vehicle appears to have been damaged.',true,NULL,20,10,CURRENT_TIMESTAMP);
INSERT INTO "NotificationCategory" ("id","use","name","description","icon","color","priority","ownerSwitch","reasonCode","enabled","sortOrder","updatedAt") VALUES ('c0000000-0000-4000-8000-000000000006','CONTACT','Security','The vehicle may not be safe','shield','#7C3AED','HIGH','EMERGENCY','SECURITY',true,60,CURRENT_TIMESTAMP);
INSERT INTO "NotificationMessageTemplate" ("id","categoryId","text","enabled","priority","sortOrder","cooldownMinutes","updatedAt") VALUES ('70000000-0000-4000-8000-000000000015','c0000000-0000-4000-8000-000000000006','Someone is tampering with your vehicle.',true,'EMERGENCY',10,5,CURRENT_TIMESTAMP);
INSERT INTO "NotificationMessageTemplate" ("id","categoryId","text","enabled","priority","sortOrder","cooldownMinutes","updatedAt") VALUES ('70000000-0000-4000-8000-000000000016','c0000000-0000-4000-8000-000000000006','Your vehicle looks unlocked.',true,NULL,20,15,CURRENT_TIMESTAMP);
INSERT INTO "NotificationMessageTemplate" ("id","categoryId","text","enabled","priority","sortOrder","cooldownMinutes","updatedAt") VALUES ('70000000-0000-4000-8000-000000000017','c0000000-0000-4000-8000-000000000006','Valuables are visible inside your vehicle.',true,NULL,30,15,CURRENT_TIMESTAMP);
INSERT INTO "NotificationCategory" ("id","use","name","description","icon","color","priority","ownerSwitch","reasonCode","enabled","sortOrder","updatedAt") VALUES ('c0000000-0000-4000-8000-000000000007','CONTACT','General','Anything else about the vehicle','message','#475569','NORMAL','ALWAYS','OTHER',true,70,CURRENT_TIMESTAMP);
INSERT INTO "NotificationMessageTemplate" ("id","categoryId","text","enabled","priority","sortOrder","cooldownMinutes","updatedAt") VALUES ('70000000-0000-4000-8000-000000000018','c0000000-0000-4000-8000-000000000007','Please come to your vehicle when you can.',true,NULL,10,10,CURRENT_TIMESTAMP);
INSERT INTO "NotificationMessageTemplate" ("id","categoryId","text","enabled","priority","sortOrder","cooldownMinutes","updatedAt") VALUES ('70000000-0000-4000-8000-000000000019','c0000000-0000-4000-8000-000000000007','I need you to move your vehicle soon.',true,NULL,20,10,CURRENT_TIMESTAMP);
INSERT INTO "NotificationCategory" ("id","use","name","description","icon","color","priority","ownerSwitch","reasonCode","enabled","sortOrder","updatedAt") VALUES ('c0000000-0000-4000-8000-000000000008','OWNER_REPLY','Owner replies','What the owner can answer','car','#2563EB','NORMAL','ALWAYS','OTHER',true,80,CURRENT_TIMESTAMP);
INSERT INTO "NotificationMessageTemplate" ("id","categoryId","text","enabled","priority","sortOrder","cooldownMinutes","updatedAt") VALUES ('70000000-0000-4000-8000-000000000020','c0000000-0000-4000-8000-000000000008','On my way, 2 minutes.',true,NULL,10,0,CURRENT_TIMESTAMP);
INSERT INTO "NotificationMessageTemplate" ("id","categoryId","text","enabled","priority","sortOrder","cooldownMinutes","updatedAt") VALUES ('70000000-0000-4000-8000-000000000021','c0000000-0000-4000-8000-000000000008','Moving it now.',true,NULL,20,0,CURRENT_TIMESTAMP);
INSERT INTO "NotificationMessageTemplate" ("id","categoryId","text","enabled","priority","sortOrder","cooldownMinutes","updatedAt") VALUES ('70000000-0000-4000-8000-000000000022','c0000000-0000-4000-8000-000000000008','Thanks for letting me know!',true,NULL,30,0,CURRENT_TIMESTAMP);
INSERT INTO "NotificationMessageTemplate" ("id","categoryId","text","enabled","priority","sortOrder","cooldownMinutes","updatedAt") VALUES ('70000000-0000-4000-8000-000000000023','c0000000-0000-4000-8000-000000000008','Sorry about that, coming now.',true,NULL,40,0,CURRENT_TIMESTAMP);
INSERT INTO "NotificationMessageTemplate" ("id","categoryId","text","enabled","priority","sortOrder","cooldownMinutes","updatedAt") VALUES ('70000000-0000-4000-8000-000000000024','c0000000-0000-4000-8000-000000000008','I''ll check it soon.',true,NULL,50,0,CURRENT_TIMESTAMP);
INSERT INTO "NotificationMessageTemplate" ("id","categoryId","text","enabled","priority","sortOrder","cooldownMinutes","updatedAt") VALUES ('70000000-0000-4000-8000-000000000025','c0000000-0000-4000-8000-000000000008','I can''t come right now. Please wait a little.',true,NULL,60,0,CURRENT_TIMESTAMP);
INSERT INTO "NotificationCategory" ("id","use","name","description","icon","color","priority","ownerSwitch","reasonCode","enabled","sortOrder","updatedAt") VALUES ('c0000000-0000-4000-8000-000000000009','VISITOR_REPLY','Visitor follow-ups','What the visitor can send after the first message','message','#475569','NORMAL','ALWAYS','OTHER',true,90,CURRENT_TIMESTAMP);
INSERT INTO "NotificationMessageTemplate" ("id","categoryId","text","enabled","priority","sortOrder","cooldownMinutes","updatedAt") VALUES ('70000000-0000-4000-8000-000000000026','c0000000-0000-4000-8000-000000000009','Thank you!',true,NULL,10,0,CURRENT_TIMESTAMP);
INSERT INTO "NotificationMessageTemplate" ("id","categoryId","text","enabled","priority","sortOrder","cooldownMinutes","updatedAt") VALUES ('70000000-0000-4000-8000-000000000027','c0000000-0000-4000-8000-000000000009','Okay, I''ll wait.',true,NULL,20,0,CURRENT_TIMESTAMP);
INSERT INTO "NotificationMessageTemplate" ("id","categoryId","text","enabled","priority","sortOrder","cooldownMinutes","updatedAt") VALUES ('70000000-0000-4000-8000-000000000028','c0000000-0000-4000-8000-000000000009','It''s still a problem.',true,NULL,30,0,CURRENT_TIMESTAMP);
INSERT INTO "NotificationMessageTemplate" ("id","categoryId","text","enabled","priority","sortOrder","cooldownMinutes","updatedAt") VALUES ('70000000-0000-4000-8000-000000000029','c0000000-0000-4000-8000-000000000009','Please hurry, it''s urgent.',true,NULL,40,0,CURRENT_TIMESTAMP);
INSERT INTO "NotificationMessageTemplate" ("id","categoryId","text","enabled","priority","sortOrder","cooldownMinutes","updatedAt") VALUES ('70000000-0000-4000-8000-000000000030','c0000000-0000-4000-8000-000000000009','All sorted now, thanks.',true,NULL,50,0,CURRENT_TIMESTAMP);
