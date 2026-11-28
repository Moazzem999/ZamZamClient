using Microsoft.AspNetCore.Mvc;

namespace ZamZamClient.Controllers;

public class SettingsController : Controller
{
    private readonly IConfiguration _configuration;
    private readonly ILogger<SettingsController> _logger;

    public SettingsController(IConfiguration configuration, ILogger<SettingsController> logger)
    {
        _configuration = configuration;
        _logger = logger;
    }

    [HttpGet]
    public IActionResult Roles()
    {
        // Server-side authentication check: ensure valid token cookie is present
        var token = Request.Cookies["zamzam_token"] ?? Request.Cookies["token"];
        if (string.IsNullOrWhiteSpace(token))
        {
            _logger.LogWarning("Unauthorized attempt to access Settings Roles without authentication. Redirecting to Login.");
            return RedirectToAction("Login", "Account");
        }

        ViewBag.ApiBaseUrl = _configuration["ApiBaseUrl"] ?? "https://localhost:7148";
        ViewBag.UserDisplayName = System.Net.WebUtility.UrlDecode(Request.Cookies["userDisplayName"] ?? "");
        ViewBag.UserDisplayEmail = System.Net.WebUtility.UrlDecode(Request.Cookies["userDisplayEmail"] ?? "");

        return View();
    }

    [HttpGet]
    public IActionResult UserRoleMappings()
    {
        // Server-side authentication check: ensure valid token cookie is present
        var token = Request.Cookies["zamzam_token"] ?? Request.Cookies["token"];
        if (string.IsNullOrWhiteSpace(token))
        {
            _logger.LogWarning("Unauthorized attempt to access Settings User Role Mappings without authentication. Redirecting to Login.");
            return RedirectToAction("Login", "Account");
        }

        ViewBag.ApiBaseUrl = _configuration["ApiBaseUrl"] ?? "https://localhost:7148";
        ViewBag.UserDisplayName = System.Net.WebUtility.UrlDecode(Request.Cookies["userDisplayName"] ?? "");
        ViewBag.UserDisplayEmail = System.Net.WebUtility.UrlDecode(Request.Cookies["userDisplayEmail"] ?? "");

        return View();
    }

    [HttpGet]
    public IActionResult SecurityManus()
    {
        // Server-side authentication check: ensure valid token cookie is present
        var token = Request.Cookies["zamzam_token"] ?? Request.Cookies["token"];
        if (string.IsNullOrWhiteSpace(token))
        {
            _logger.LogWarning("Unauthorized attempt to access Settings SecurityManus without authentication. Redirecting to Login.");
            return RedirectToAction("Login", "Account");
        }

        ViewBag.ApiBaseUrl = _configuration["ApiBaseUrl"] ?? "https://localhost:7148";
        ViewBag.UserDisplayName = System.Net.WebUtility.UrlDecode(Request.Cookies["userDisplayName"] ?? "");
        ViewBag.UserDisplayEmail = System.Net.WebUtility.UrlDecode(Request.Cookies["userDisplayEmail"] ?? "");

        return View();
    }

    [HttpGet]
    public IActionResult RolePermissions()
    {
        // Server-side authentication check: ensure valid token cookie is present
        var token = Request.Cookies["zamzam_token"] ?? Request.Cookies["token"];
        if (string.IsNullOrWhiteSpace(token))
        {
            _logger.LogWarning("Unauthorized attempt to access Settings RolePermissions without authentication. Redirecting to Login.");
            return RedirectToAction("Login", "Account");
        }

        ViewBag.ApiBaseUrl = _configuration["ApiBaseUrl"] ?? "https://localhost:7148";
        ViewBag.UserDisplayName = System.Net.WebUtility.UrlDecode(Request.Cookies["userDisplayName"] ?? "");
        ViewBag.UserDisplayEmail = System.Net.WebUtility.UrlDecode(Request.Cookies["userDisplayEmail"] ?? "");

        return View();
    }
}
