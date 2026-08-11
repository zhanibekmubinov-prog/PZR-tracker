BEGIN TRY

BEGIN TRAN;

-- AlterTable
ALTER TABLE [dbo].[SerialUnit] ADD [trips] INT NOT NULL CONSTRAINT [SerialUnit_trips_df] DEFAULT 0;

-- CreateIndex
CREATE NONCLUSTERED INDEX [SerialUnit_siteId_idx] ON [dbo].[SerialUnit]([siteId]);

COMMIT TRAN;

END TRY
BEGIN CATCH

IF @@TRANCOUNT > 0
BEGIN
    ROLLBACK TRAN;
END;
THROW

END CATCH

