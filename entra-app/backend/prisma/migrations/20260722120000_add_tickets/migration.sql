BEGIN TRY

BEGIN TRAN;

-- CreateTable
CREATE TABLE [dbo].[Ticket] (
    [id] NVARCHAR(30) NOT NULL,
    [type] NVARCHAR(20) NOT NULL,
    [message] NVARCHAR(max) NOT NULL,
    [status] NVARCHAR(20) NOT NULL CONSTRAINT [Ticket_status_df] DEFAULT 'OPEN',
    [readByAdmin] BIT NOT NULL CONSTRAINT [Ticket_readByAdmin_df] DEFAULT 0,
    [userId] NVARCHAR(30),
    [userEmail] NVARCHAR(320) NOT NULL,
    [userName] NVARCHAR(1000),
    [createdAt] DATETIME2 NOT NULL CONSTRAINT [Ticket_createdAt_df] DEFAULT CURRENT_TIMESTAMP,
    [resolvedAt] DATETIME2,
    CONSTRAINT [Ticket_pkey] PRIMARY KEY CLUSTERED ([id])
);

-- CreateIndex
CREATE NONCLUSTERED INDEX [Ticket_status_idx] ON [dbo].[Ticket]([status]);

-- CreateIndex
CREATE NONCLUSTERED INDEX [Ticket_createdAt_idx] ON [dbo].[Ticket]([createdAt]);

-- AddForeignKey
ALTER TABLE [dbo].[Ticket] ADD CONSTRAINT [Ticket_userId_fkey] FOREIGN KEY ([userId]) REFERENCES [dbo].[User]([id]) ON DELETE NO ACTION ON UPDATE NO ACTION;

COMMIT TRAN;

END TRY
BEGIN CATCH

IF @@TRANCOUNT > 0
BEGIN
    ROLLBACK TRAN;
END;
THROW

END CATCH
