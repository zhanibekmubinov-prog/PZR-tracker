BEGIN TRY

BEGIN TRAN;

-- CreateTable
CREATE TABLE [dbo].[User] (
    [id] NVARCHAR(30) NOT NULL,
    [oid] NVARCHAR(64) NOT NULL,
    [email] NVARCHAR(320) NOT NULL,
    [name] NVARCHAR(1000) NOT NULL,
    [jobTitle] NVARCHAR(1000),
    [department] NVARCHAR(1000),
    [photoBase64] NVARCHAR(max),
    [role] NVARCHAR(30) NOT NULL CONSTRAINT [User_role_df] DEFAULT 'VIEWER',
    [status] NVARCHAR(30) NOT NULL CONSTRAINT [User_status_df] DEFAULT 'active',
    [lastLoginAt] DATETIME2,
    [createdAt] DATETIME2 NOT NULL CONSTRAINT [User_createdAt_df] DEFAULT CURRENT_TIMESTAMP,
    [updatedAt] DATETIME2 NOT NULL,
    CONSTRAINT [User_pkey] PRIMARY KEY CLUSTERED ([id]),
    CONSTRAINT [User_oid_key] UNIQUE NONCLUSTERED ([oid]),
    CONSTRAINT [User_email_key] UNIQUE NONCLUSTERED ([email])
);

-- CreateTable
CREATE TABLE [dbo].[LoginLog] (
    [id] NVARCHAR(30) NOT NULL,
    [userId] NVARCHAR(30),
    [email] NVARCHAR(320) NOT NULL,
    [success] BIT NOT NULL,
    [reason] NVARCHAR(1000),
    [ip] NVARCHAR(1000),
    [userAgent] NVARCHAR(1000),
    [browser] NVARCHAR(1000),
    [device] NVARCHAR(1000),
    [createdAt] DATETIME2 NOT NULL CONSTRAINT [LoginLog_createdAt_df] DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT [LoginLog_pkey] PRIMARY KEY CLUSTERED ([id])
);

-- CreateTable
CREATE TABLE [dbo].[District] (
    [id] NVARCHAR(30) NOT NULL,
    [name] NVARCHAR(300) NOT NULL,
    [createdAt] DATETIME2 NOT NULL CONSTRAINT [District_createdAt_df] DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT [District_pkey] PRIMARY KEY CLUSTERED ([id]),
    CONSTRAINT [District_name_key] UNIQUE NONCLUSTERED ([name])
);

-- CreateTable
CREATE TABLE [dbo].[Site] (
    [id] NVARCHAR(30) NOT NULL,
    [name] NVARCHAR(300) NOT NULL,
    [type] NVARCHAR(30) NOT NULL CONSTRAINT [Site_type_df] DEFAULT 'FIELD',
    [districtId] NVARCHAR(30),
    [createdAt] DATETIME2 NOT NULL CONSTRAINT [Site_createdAt_df] DEFAULT CURRENT_TIMESTAMP,
    [updatedAt] DATETIME2 NOT NULL,
    CONSTRAINT [Site_pkey] PRIMARY KEY CLUSTERED ([id]),
    CONSTRAINT [Site_name_key] UNIQUE NONCLUSTERED ([name])
);

-- CreateTable
CREATE TABLE [dbo].[Position] (
    [id] NVARCHAR(30) NOT NULL,
    [category] NVARCHAR(30) NOT NULL,
    [code] NVARCHAR(200) NOT NULL,
    [displayName] NVARCHAR(1000) NOT NULL,
    [size] NVARCHAR(1000),
    [thread] NVARCHAR(1000),
    [ptype] NVARCHAR(1000),
    [active] BIT NOT NULL CONSTRAINT [Position_active_df] DEFAULT 1,
    [createdAt] DATETIME2 NOT NULL CONSTRAINT [Position_createdAt_df] DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT [Position_pkey] PRIMARY KEY CLUSTERED ([id]),
    CONSTRAINT [Position_code_key] UNIQUE NONCLUSTERED ([code])
);

-- CreateTable
CREATE TABLE [dbo].[Stock] (
    [id] NVARCHAR(30) NOT NULL,
    [siteId] NVARCHAR(30) NOT NULL,
    [positionId] NVARCHAR(30) NOT NULL,
    [bucket] NVARCHAR(20) NOT NULL,
    [quantity] INT NOT NULL CONSTRAINT [Stock_quantity_df] DEFAULT 0,
    [updatedAt] DATETIME2 NOT NULL,
    CONSTRAINT [Stock_pkey] PRIMARY KEY CLUSTERED ([id]),
    CONSTRAINT [Stock_siteId_positionId_bucket_key] UNIQUE NONCLUSTERED ([siteId],[positionId],[bucket])
);

-- CreateTable
CREATE TABLE [dbo].[Operation] (
    [id] NVARCHAR(30) NOT NULL,
    [type] NVARCHAR(20) NOT NULL,
    [positionId] NVARCHAR(30) NOT NULL,
    [fromSiteId] NVARCHAR(30),
    [fromBucket] NVARCHAR(20),
    [toSiteId] NVARCHAR(30),
    [toBucket] NVARCHAR(20),
    [quantity] INT NOT NULL,
    [comment] NVARCHAR(1000),
    [userId] NVARCHAR(30),
    [userEmail] NVARCHAR(320) NOT NULL,
    [importBatchId] NVARCHAR(30),
    [sessionId] NVARCHAR(30),
    [reversalOfId] NVARCHAR(30),
    [createdAt] DATETIME2 NOT NULL CONSTRAINT [Operation_createdAt_df] DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT [Operation_pkey] PRIMARY KEY CLUSTERED ([id])
);

-- CreateTable
CREATE TABLE [dbo].[ImportBatch] (
    [id] NVARCHAR(30) NOT NULL,
    [userEmail] NVARCHAR(320) NOT NULL,
    [filename] NVARCHAR(1000),
    [status] NVARCHAR(20) NOT NULL CONSTRAINT [ImportBatch_status_df] DEFAULT 'PENDING',
    [countNew] INT NOT NULL CONSTRAINT [ImportBatch_countNew_df] DEFAULT 0,
    [countUpdate] INT NOT NULL CONSTRAINT [ImportBatch_countUpdate_df] DEFAULT 0,
    [countUnchanged] INT NOT NULL CONSTRAINT [ImportBatch_countUnchanged_df] DEFAULT 0,
    [countError] INT NOT NULL CONSTRAINT [ImportBatch_countError_df] DEFAULT 0,
    [createdAt] DATETIME2 NOT NULL CONSTRAINT [ImportBatch_createdAt_df] DEFAULT CURRENT_TIMESTAMP,
    [appliedAt] DATETIME2,
    CONSTRAINT [ImportBatch_pkey] PRIMARY KEY CLUSTERED ([id])
);

-- CreateTable
CREATE TABLE [dbo].[ImportRow] (
    [id] NVARCHAR(30) NOT NULL,
    [batchId] NVARCHAR(30) NOT NULL,
    [rowNumber] INT NOT NULL,
    [raw] NVARCHAR(max) NOT NULL,
    [action] NVARCHAR(20) NOT NULL,
    [message] NVARCHAR(1000),
    [siteName] NVARCHAR(1000),
    [positionCode] NVARCHAR(1000),
    [bucket] NVARCHAR(20),
    [quantity] INT,
    CONSTRAINT [ImportRow_pkey] PRIMARY KEY CLUSTERED ([id])
);

-- CreateTable
CREATE TABLE [dbo].[InventorySession] (
    [id] NVARCHAR(30) NOT NULL,
    [siteId] NVARCHAR(30) NOT NULL,
    [status] NVARCHAR(20) NOT NULL CONSTRAINT [InventorySession_status_df] DEFAULT 'OPEN',
    [startedById] NVARCHAR(30),
    [startedByEmail] NVARCHAR(320) NOT NULL,
    [approvedByEmail] NVARCHAR(320),
    [note] NVARCHAR(1000),
    [createdAt] DATETIME2 NOT NULL CONSTRAINT [InventorySession_createdAt_df] DEFAULT CURRENT_TIMESTAMP,
    [completedAt] DATETIME2,
    [approvedAt] DATETIME2,
    CONSTRAINT [InventorySession_pkey] PRIMARY KEY CLUSTERED ([id])
);

-- CreateTable
CREATE TABLE [dbo].[InventoryLine] (
    [id] NVARCHAR(30) NOT NULL,
    [sessionId] NVARCHAR(30) NOT NULL,
    [positionId] NVARCHAR(30) NOT NULL,
    [bucket] NVARCHAR(20) NOT NULL,
    [expectedQty] INT NOT NULL,
    [actualQty] INT,
    CONSTRAINT [InventoryLine_pkey] PRIMARY KEY CLUSTERED ([id]),
    CONSTRAINT [InventoryLine_sessionId_positionId_bucket_key] UNIQUE NONCLUSTERED ([sessionId],[positionId],[bucket])
);

-- CreateTable
CREATE TABLE [dbo].[SerialUnit] (
    [id] NVARCHAR(30) NOT NULL,
    [serial] NVARCHAR(100) NOT NULL,
    [positionId] NVARCHAR(30) NOT NULL,
    [siteId] NVARCHAR(30),
    [bucket] NVARCHAR(20),
    [status] NVARCHAR(30) NOT NULL CONSTRAINT [SerialUnit_status_df] DEFAULT 'in_stock',
    [createdAt] DATETIME2 NOT NULL CONSTRAINT [SerialUnit_createdAt_df] DEFAULT CURRENT_TIMESTAMP,
    [updatedAt] DATETIME2 NOT NULL,
    CONSTRAINT [SerialUnit_pkey] PRIMARY KEY CLUSTERED ([id]),
    CONSTRAINT [SerialUnit_serial_key] UNIQUE NONCLUSTERED ([serial])
);

-- CreateTable
CREATE TABLE [dbo].[AppSetting] (
    [key] NVARCHAR(200) NOT NULL,
    [value] NVARCHAR(1000) NOT NULL,
    [updatedAt] DATETIME2 NOT NULL,
    CONSTRAINT [AppSetting_pkey] PRIMARY KEY CLUSTERED ([key])
);

-- CreateIndex
CREATE NONCLUSTERED INDEX [LoginLog_createdAt_idx] ON [dbo].[LoginLog]([createdAt]);

-- CreateIndex
CREATE NONCLUSTERED INDEX [Site_districtId_idx] ON [dbo].[Site]([districtId]);

-- CreateIndex
CREATE NONCLUSTERED INDEX [Position_category_idx] ON [dbo].[Position]([category]);

-- CreateIndex
CREATE NONCLUSTERED INDEX [Stock_positionId_idx] ON [dbo].[Stock]([positionId]);

-- CreateIndex
CREATE NONCLUSTERED INDEX [Stock_siteId_idx] ON [dbo].[Stock]([siteId]);

-- CreateIndex
CREATE NONCLUSTERED INDEX [Operation_positionId_idx] ON [dbo].[Operation]([positionId]);

-- CreateIndex
CREATE NONCLUSTERED INDEX [Operation_createdAt_idx] ON [dbo].[Operation]([createdAt]);

-- CreateIndex
CREATE NONCLUSTERED INDEX [Operation_type_idx] ON [dbo].[Operation]([type]);

-- CreateIndex
CREATE NONCLUSTERED INDEX [ImportRow_batchId_idx] ON [dbo].[ImportRow]([batchId]);

-- CreateIndex
CREATE NONCLUSTERED INDEX [InventorySession_siteId_idx] ON [dbo].[InventorySession]([siteId]);

-- CreateIndex
CREATE NONCLUSTERED INDEX [InventoryLine_sessionId_idx] ON [dbo].[InventoryLine]([sessionId]);

-- CreateIndex
CREATE NONCLUSTERED INDEX [SerialUnit_positionId_idx] ON [dbo].[SerialUnit]([positionId]);

-- AddForeignKey
ALTER TABLE [dbo].[LoginLog] ADD CONSTRAINT [LoginLog_userId_fkey] FOREIGN KEY ([userId]) REFERENCES [dbo].[User]([id]) ON DELETE NO ACTION ON UPDATE NO ACTION;

-- AddForeignKey
ALTER TABLE [dbo].[Site] ADD CONSTRAINT [Site_districtId_fkey] FOREIGN KEY ([districtId]) REFERENCES [dbo].[District]([id]) ON DELETE NO ACTION ON UPDATE NO ACTION;

-- AddForeignKey
ALTER TABLE [dbo].[Stock] ADD CONSTRAINT [Stock_siteId_fkey] FOREIGN KEY ([siteId]) REFERENCES [dbo].[Site]([id]) ON DELETE NO ACTION ON UPDATE NO ACTION;

-- AddForeignKey
ALTER TABLE [dbo].[Stock] ADD CONSTRAINT [Stock_positionId_fkey] FOREIGN KEY ([positionId]) REFERENCES [dbo].[Position]([id]) ON DELETE NO ACTION ON UPDATE NO ACTION;

-- AddForeignKey
ALTER TABLE [dbo].[Operation] ADD CONSTRAINT [Operation_positionId_fkey] FOREIGN KEY ([positionId]) REFERENCES [dbo].[Position]([id]) ON DELETE NO ACTION ON UPDATE NO ACTION;

-- AddForeignKey
ALTER TABLE [dbo].[Operation] ADD CONSTRAINT [Operation_fromSiteId_fkey] FOREIGN KEY ([fromSiteId]) REFERENCES [dbo].[Site]([id]) ON DELETE NO ACTION ON UPDATE NO ACTION;

-- AddForeignKey
ALTER TABLE [dbo].[Operation] ADD CONSTRAINT [Operation_toSiteId_fkey] FOREIGN KEY ([toSiteId]) REFERENCES [dbo].[Site]([id]) ON DELETE NO ACTION ON UPDATE NO ACTION;

-- AddForeignKey
ALTER TABLE [dbo].[Operation] ADD CONSTRAINT [Operation_userId_fkey] FOREIGN KEY ([userId]) REFERENCES [dbo].[User]([id]) ON DELETE NO ACTION ON UPDATE NO ACTION;

-- AddForeignKey
ALTER TABLE [dbo].[Operation] ADD CONSTRAINT [Operation_importBatchId_fkey] FOREIGN KEY ([importBatchId]) REFERENCES [dbo].[ImportBatch]([id]) ON DELETE NO ACTION ON UPDATE NO ACTION;

-- AddForeignKey
ALTER TABLE [dbo].[Operation] ADD CONSTRAINT [Operation_sessionId_fkey] FOREIGN KEY ([sessionId]) REFERENCES [dbo].[InventorySession]([id]) ON DELETE NO ACTION ON UPDATE NO ACTION;

-- AddForeignKey
ALTER TABLE [dbo].[ImportRow] ADD CONSTRAINT [ImportRow_batchId_fkey] FOREIGN KEY ([batchId]) REFERENCES [dbo].[ImportBatch]([id]) ON DELETE CASCADE ON UPDATE NO ACTION;

-- AddForeignKey
ALTER TABLE [dbo].[InventorySession] ADD CONSTRAINT [InventorySession_siteId_fkey] FOREIGN KEY ([siteId]) REFERENCES [dbo].[Site]([id]) ON DELETE NO ACTION ON UPDATE NO ACTION;

-- AddForeignKey
ALTER TABLE [dbo].[InventorySession] ADD CONSTRAINT [InventorySession_startedById_fkey] FOREIGN KEY ([startedById]) REFERENCES [dbo].[User]([id]) ON DELETE NO ACTION ON UPDATE NO ACTION;

-- AddForeignKey
ALTER TABLE [dbo].[InventoryLine] ADD CONSTRAINT [InventoryLine_sessionId_fkey] FOREIGN KEY ([sessionId]) REFERENCES [dbo].[InventorySession]([id]) ON DELETE CASCADE ON UPDATE NO ACTION;

-- AddForeignKey
ALTER TABLE [dbo].[InventoryLine] ADD CONSTRAINT [InventoryLine_positionId_fkey] FOREIGN KEY ([positionId]) REFERENCES [dbo].[Position]([id]) ON DELETE NO ACTION ON UPDATE NO ACTION;

-- AddForeignKey
ALTER TABLE [dbo].[SerialUnit] ADD CONSTRAINT [SerialUnit_positionId_fkey] FOREIGN KEY ([positionId]) REFERENCES [dbo].[Position]([id]) ON DELETE NO ACTION ON UPDATE NO ACTION;

COMMIT TRAN;

END TRY
BEGIN CATCH

IF @@TRANCOUNT > 0
BEGIN
    ROLLBACK TRAN;
END;
THROW

END CATCH

