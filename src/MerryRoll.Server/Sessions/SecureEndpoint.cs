using System.Security.Cryptography;
using System.Security.Cryptography.X509Certificates;

namespace MerryRoll.Server.Sessions;

/// <summary>Optional https next to http. A bad certificate must never keep the game from starting.</summary>
public static class SecureEndpoint
{
    /// <summary>Loads fullchain.pem and privkey.pem; the first certificate carries the private key.</summary>
    public static bool TryLoad(string? directory, DateTimeOffset now, out X509Certificate2Collection chain, out string problem)
    {
        chain = [];
        problem = "no certificate configured";
        if (string.IsNullOrWhiteSpace(directory)) return false;
        var certFile = Path.Combine(directory, "fullchain.pem");
        var keyFile = Path.Combine(directory, "privkey.pem");
        if (!File.Exists(certFile) || !File.Exists(keyFile)) return false;
        try
        {
            var leaf = X509Certificate2.CreateFromPemFile(certFile, keyFile);
            if (leaf.NotAfter.ToUniversalTime() <= now.UtcDateTime)
            {
                problem = $"certificate expired on {leaf.NotAfter:yyyy-MM-dd}";
                leaf.Dispose();
                return false;
            }
            var all = new X509Certificate2Collection();
            all.ImportFromPemFile(certFile);
            chain.Add(leaf);
            foreach (var issuer in all.Skip(1)) chain.Add(issuer);
            return true;
        }
        catch (Exception ex) when (ex is CryptographicException or IOException or UnauthorizedAccessException or ArgumentException)
        {
            problem = $"certificate not usable ({ex.GetType().Name})";
            return false;
        }
    }
}
