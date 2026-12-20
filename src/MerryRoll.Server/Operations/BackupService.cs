using MerryRoll.Server.Persistence;
using Microsoft.EntityFrameworkCore;

namespace MerryRoll.Server.Operations;

/// <summary>
/// Writes a consistent copy of the database every few minutes (SQLite VACUUM INTO) to /data/backups
/// and keeps the newest copies. Works offline; restore = stop container, copy file back.
/// </summary>
public sealed class BackupService(IDbContextFactory<MerryRollDb> dbFactory, string backupDir, ILogger<BackupService> logger) : BackgroundService
{
    public static readonly TimeSpan Interval = TimeSpan.FromMinutes(5);
    public const int Keep = 24;

    protected override async Task ExecuteAsync(CancellationToken stoppingToken)
    {
        Directory.CreateDirectory(backupDir);
        using var timer = new PeriodicTimer(Interval);
        while (await timer.WaitForNextTickAsync(stoppingToken))
        {
            try { await BackupNowAsync(stoppingToken); }
            catch (Exception ex) when (ex is not OperationCanceledException)
            {
                logger.LogWarning(ex, "Backup failed");
            }
        }
    }

    public async Task<string> BackupNowAsync(CancellationToken ct = default)
    {
        var file = Path.Combine(backupDir, $"merryroll-{DateTime.Now:yyyyMMdd-HHmmss}.db");
        await using var db = await dbFactory.CreateDbContextAsync(ct);
        await db.Database.ExecuteSqlAsync($"VACUUM INTO {file}", ct);
        foreach (var old in Directory.GetFiles(backupDir, "merryroll-*.db").Order().Reverse().Skip(Keep))
            File.Delete(old);
        return file;
    }
}
