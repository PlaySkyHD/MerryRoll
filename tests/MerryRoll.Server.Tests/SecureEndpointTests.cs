using System.Security.Cryptography;
using System.Security.Cryptography.X509Certificates;
using MerryRoll.Server.Sessions;
using Microsoft.AspNetCore.Http;

namespace MerryRoll.Server.Tests;

public sealed class SecureEndpointTests : IDisposable
{
    private static readonly DateTimeOffset Now = new(2026, 12, 24, 18, 0, 0, TimeSpan.Zero);
    private readonly string _dir = Directory.CreateTempSubdirectory("merryroll-tls").FullName;

    public void Dispose() => Directory.Delete(_dir, true);

    private void WriteCertificate(DateTimeOffset until)
    {
        using var key = ECDsa.Create(ECCurve.NamedCurves.nistP256);
        using var cert = new CertificateRequest("CN=board.test", key, HashAlgorithmName.SHA256).CreateSelfSigned(Now.AddDays(-30), until);
        File.WriteAllText(Path.Combine(_dir, "fullchain.pem"), cert.ExportCertificatePem());
        File.WriteAllText(Path.Combine(_dir, "privkey.pem"), key.ExportPkcs8PrivateKeyPem());
    }

    [Fact]
    public void Valid_certificate_is_used()
    {
        WriteCertificate(Now.AddDays(60));
        Assert.True(SecureEndpoint.TryLoad(_dir, Now, out var chain, out var problem), problem);
        Assert.True(chain[0].HasPrivateKey);
    }

    [Fact]
    public void Missing_directory_or_files_keep_http_only()
    {
        Assert.False(SecureEndpoint.TryLoad(null, Now, out _, out _));
        Assert.False(SecureEndpoint.TryLoad(_dir, Now, out _, out _));
    }

    [Fact]
    public void Broken_certificate_keeps_http_only()
    {
        WriteCertificate(Now.AddDays(60));
        File.WriteAllText(Path.Combine(_dir, "privkey.pem"), "kaputt");
        Assert.False(SecureEndpoint.TryLoad(_dir, Now, out _, out _));
    }

    [Fact]
    public void Expired_certificate_keeps_http_only()
    {
        WriteCertificate(Now.AddDays(-1));
        Assert.False(SecureEndpoint.TryLoad(_dir, Now, out _, out _));
    }

    [Fact]
    public void Qr_address_stays_http_when_the_board_uses_https()
    {
        var request = new DefaultHttpContext().Request;
        request.Scheme = "https";
        request.Host = new HostString("board.test", 8443);
        var url = LanAddress.BaseUrl(request, null, "http://+:8080;https://+:8443");
        Assert.StartsWith("http://", url);
        Assert.EndsWith(":8080", url);
        Assert.DoesNotContain("board.test", url);
        Assert.Equal("http://fixed:1", LanAddress.BaseUrl(request, "http://fixed:1/", "http://+:8080"));
    }
}
