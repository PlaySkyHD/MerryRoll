using System.Net;
using System.Net.NetworkInformation;
using System.Net.Sockets;
using Microsoft.AspNetCore.Http;

namespace MerryRoll.Server.Sessions;

/// <summary>Finds the address phones should use. Never returns localhost unless nothing else exists.</summary>
public static class LanAddress
{
    public static IReadOnlyList<IPAddress> Candidates() =>
        NetworkInterface.GetAllNetworkInterfaces()
            .Where(n => n.OperationalStatus == OperationalStatus.Up && n.NetworkInterfaceType != NetworkInterfaceType.Loopback)
            .Where(n => !n.Name.StartsWith("docker", StringComparison.Ordinal) && !n.Name.StartsWith("br-", StringComparison.Ordinal)
                        && !n.Name.StartsWith("veth", StringComparison.Ordinal))
            .SelectMany(n => n.GetIPProperties().UnicastAddresses.Select(a => a.Address))
            .Where(a => a.AddressFamily == AddressFamily.InterNetwork && !IPAddress.IsLoopback(a))
            .OrderBy(a => IsPrivate(a) ? 0 : 1)
            .ThenBy(a => a.GetAddressBytes()[0] == 192 ? 0 : 1)
            .ToList();

    private static bool IsPrivate(IPAddress a)
    {
        var b = a.GetAddressBytes();
        return b[0] == 10 || (b[0] == 172 && b[1] is >= 16 and <= 31) || (b[0] == 192 && b[1] == 168);
    }

    public static string BaseUrl(HttpRequest request, string? configured, string? listenUrls = null)
    {
        if (!string.IsNullOrWhiteSpace(configured)) return configured.TrimEnd('/');
        // The https name needs the internet to resolve; phones get the plain LAN address, which always works.
        if (request.IsHttps && HttpPort(listenUrls) is { } httpPort && Candidates().FirstOrDefault() is { } lan) return $"http://{lan}:{httpPort}";
        var host = request.Host.Host;
        var isLocal = host is "localhost" or "127.0.0.1" or "[::1]" or "::1";
        if (!isLocal) return $"{request.Scheme}://{request.Host}";
        var ip = Candidates().FirstOrDefault();
        var port = request.Host.Port is { } p ? $":{p}" : "";
        return ip is null ? $"{request.Scheme}://{request.Host}" : $"{request.Scheme}://{ip}{port}";
    }

    private static int? HttpPort(string? listenUrls) =>
        (listenUrls ?? "").Split(';', StringSplitOptions.TrimEntries | StringSplitOptions.RemoveEmptyEntries)
            .Where(u => u.StartsWith("http://", StringComparison.OrdinalIgnoreCase))
            .Select(u => (int?)BindingAddress.Parse(u).Port)
            .FirstOrDefault();
}
