using System.Net;
using System.Text.Json;
using Microsoft.AspNetCore.Mvc;
using Microsoft.AspNetCore.Mvc.Filters;

namespace ZamZamClient.Filters;

/// <summary>
/// Enforces view permissions stored in the 'zamzam_sidebar_menus' cookie
/// so users cannot access unpermitted submenus directly via URL.
/// </summary>
public class MenuPermissionFilter : IActionFilter
{
    private readonly ILogger<MenuPermissionFilter> _logger;

    public MenuPermissionFilter(ILogger<MenuPermissionFilter> logger)
    {
        _logger = logger;
    }

    public void OnActionExecuting(ActionExecutingContext context)
    {
        var controller = context.RouteData.Values["controller"]?.ToString() ?? string.Empty;
        var action = context.RouteData.Values["action"]?.ToString() ?? string.Empty;

        // Public Home pages, Auth endpoints, PermissionDenied, and Dashboard landing page are exempt
        if (string.Equals(controller, "Home", StringComparison.OrdinalIgnoreCase))
        {
            return;
        }

        if (string.Equals(controller, "Account", StringComparison.OrdinalIgnoreCase) &&
            (string.Equals(action, "Login", StringComparison.OrdinalIgnoreCase) ||
             string.Equals(action, "Logout", StringComparison.OrdinalIgnoreCase) ||
             string.Equals(action, "PermissionDenied", StringComparison.OrdinalIgnoreCase)))
        {
            return;
        }

        if (string.Equals(controller, "Dashboard", StringComparison.OrdinalIgnoreCase) &&
            string.Equals(action, "Index", StringComparison.OrdinalIgnoreCase))
        {
            return;
        }

        // Let Employee/Index redirect to Employee/List, where the filter checks List permission
        if (string.Equals(controller, "Employee", StringComparison.OrdinalIgnoreCase) &&
            string.Equals(action, "Index", StringComparison.OrdinalIgnoreCase))
        {
            return;
        }

        var request = context.HttpContext.Request;
        var token = request.Cookies["zamzam_token"] ?? request.Cookies["token"];
        if (string.IsNullOrWhiteSpace(token))
        {
            context.Result = new RedirectToActionResult("Login", "Account", null);
            return;
        }

        if (!request.Cookies.TryGetValue("zamzam_sidebar_menus", out var rawMenusCookie) ||
            string.IsNullOrWhiteSpace(rawMenusCookie))
        {
            _logger.LogWarning("Access denied to {Controller}/{Action}: missing sidebar permissions cookie.", controller, action);
            context.Result = new RedirectToActionResult("PermissionDenied", "Account", null);
            return;
        }

        try
        {
            var decodedJson = WebUtility.UrlDecode(rawMenusCookie) ?? "[]";
            using var doc = JsonDocument.Parse(decodedJson);

            if (doc.RootElement.ValueKind != JsonValueKind.Array)
            {
                context.Result = new RedirectToActionResult("PermissionDenied", "Account", null);
                return;
            }

            var hasPermission = false;
            foreach (var element in doc.RootElement.EnumerateArray())
            {
                var menuController = element.TryGetProperty("c", out var cEl) ? (cEl.GetString() ?? "") : "";
                var menuAction = element.TryGetProperty("a", out var aEl) ? (aEl.GetString() ?? "") : "";

                if (!string.IsNullOrWhiteSpace(menuController) &&
                    !string.IsNullOrWhiteSpace(menuAction) &&
                    string.Equals(menuController, controller, StringComparison.OrdinalIgnoreCase) &&
                    string.Equals(menuAction, action, StringComparison.OrdinalIgnoreCase))
                {
                    hasPermission = true;
                    break;
                }
            }

            if (!hasPermission)
            {
                _logger.LogWarning("Permission denied for {Controller}/{Action}.", controller, action);
                context.Result = new RedirectToActionResult("PermissionDenied", "Account", null);
            }
        }
        catch (Exception ex)
        {
            _logger.LogWarning(ex, "Failed to parse sidebar permissions cookie for {Controller}/{Action}.", controller, action);
            context.Result = new RedirectToActionResult("PermissionDenied", "Account", null);
        }
    }

    public void OnActionExecuted(ActionExecutedContext context)
    {
    }
}
