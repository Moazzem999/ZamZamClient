using Microsoft.AspNetCore.Mvc;
using ZamZamClient.Models;

namespace ZamZamClient.Controllers;

public class AccountController : Controller
{
    private readonly IConfiguration _configuration;
    private readonly ILogger<AccountController> _logger;

    public AccountController(IConfiguration configuration, ILogger<AccountController> logger)
    {
        _configuration = configuration;
        _logger = logger;
    }

    [HttpGet]
    public IActionResult Login(string? returnUrl = null)
    {
        ViewBag.ApiBaseUrl = _configuration["ApiBaseUrl"] ?? "https://localhost:7148";

        var model = new LoginViewModel
        {
            ReturnUrl = returnUrl
        };
        return View(model);
    }

    [HttpGet]
    public IActionResult ChangePassword()
    {
        var token = Request.Cookies["zamzam_token"] ?? Request.Cookies["token"];
        if (string.IsNullOrWhiteSpace(token))
        {
            _logger.LogWarning("Unauthorized attempt to access Change Password without authentication. Redirecting to Login.");
            return RedirectToAction("Login", "Account");
        }

        ViewBag.ApiBaseUrl = _configuration["ApiBaseUrl"] ?? "https://localhost:7148";
        ViewBag.UserDisplayName = System.Net.WebUtility.UrlDecode(Request.Cookies["userDisplayName"] ?? "");
        ViewBag.UserDisplayEmail = System.Net.WebUtility.UrlDecode(Request.Cookies["userDisplayEmail"] ?? "");

        return View();
    }

    [HttpGet]
    public IActionResult PermissionDenied()
    {
        var token = Request.Cookies["zamzam_token"] ?? Request.Cookies["token"];
        if (string.IsNullOrWhiteSpace(token))
        {
            return RedirectToAction("Login", "Account");
        }

        Response.StatusCode = 403;
        ViewBag.UserDisplayName = System.Net.WebUtility.UrlDecode(Request.Cookies["userDisplayName"] ?? "");
        ViewBag.UserDisplayEmail = System.Net.WebUtility.UrlDecode(Request.Cookies["userDisplayEmail"] ?? "");
        return View();
    }

    [HttpGet]
    public IActionResult Logout()
    {
        _logger.LogInformation("User logged out.");
        Response.Cookies.Delete("zamzam_token");
        Response.Cookies.Delete("token");
        Response.Cookies.Delete("userDisplayName");
        Response.Cookies.Delete("userDisplayEmail");
        ZamZamClient.Filters.SidebarMenuCookieHelper.DeleteSidebarMenuCookies(Response.Cookies);
        return RedirectToAction("Login", "Account");
    }
}
