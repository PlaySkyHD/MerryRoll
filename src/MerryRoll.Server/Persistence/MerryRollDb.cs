using Microsoft.EntityFrameworkCore;

namespace MerryRoll.Server.Persistence;

public sealed class SessionRow
{
    public string Id { get; set; } = "";
    public string Kind { get; set; } = "Main";
    public string JoinCode { get; set; } = "";
    public string HostTokenHash { get; set; } = "";
    public int Version { get; set; }
    public string StateJson { get; set; } = "";
    public DateTime CreatedAt { get; set; }
    public DateTime UpdatedAt { get; set; }
    public DateTime? ArchivedAt { get; set; }
}

public sealed class ProcessedCommandRow
{
    public string SessionId { get; set; } = "";
    public Guid CommandId { get; set; }
    public string ResultJson { get; set; } = "";
    public DateTime CreatedAt { get; set; }
}

public sealed class DeviceRow
{
    public string SessionId { get; set; } = "";
    public int Seat { get; set; }
    public string DeviceTokenHash { get; set; } = "";
    public DateTime ClaimedAt { get; set; }
}

public sealed class MerryRollDb(DbContextOptions<MerryRollDb> options) : DbContext(options)
{
    public DbSet<SessionRow> Sessions => Set<SessionRow>();
    public DbSet<ProcessedCommandRow> ProcessedCommands => Set<ProcessedCommandRow>();
    public DbSet<DeviceRow> Devices => Set<DeviceRow>();

    protected override void OnModelCreating(ModelBuilder b)
    {
        b.Entity<SessionRow>(e =>
        {
            e.HasKey(x => x.Id);
            e.HasIndex(x => x.JoinCode);
            e.Property(x => x.Version).IsConcurrencyToken();
        });
        b.Entity<ProcessedCommandRow>(e => e.HasKey(x => new { x.SessionId, x.CommandId }));
        b.Entity<DeviceRow>(e => e.HasKey(x => new { x.SessionId, x.Seat }));
    }
}
