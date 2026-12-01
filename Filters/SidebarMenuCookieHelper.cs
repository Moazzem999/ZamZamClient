using System.Net;
using System.Text;
using Microsoft.AspNetCore.Http;

namespace ZamZamClient.Filters;

/// <summary>
/// Reads and clears the 'zamzam_sidebar_menus' cookie, supporting both single-cookie
/// storage and chunked cookies ('zamzam_sidebar_menus_0..N') when the payload exceeds 4 KB.
/// </summary>
public static class SidebarMenuCookieHelper
{
    public const string CookieName = "zamzam_sidebar_menus";
    public const string ChunkCountCookieName = "zamzam_sidebar_menus_count";
    public const int MaxChunkClearCount = 20;

    public static bool TryGetSidebarMenusJson(IRequestCookieCollection cookies, out string decodedJson)
    {
        decodedJson = "[]";

        if (cookies.TryGetValue(CookieName, out var singleRaw) && !string.IsNullOrWhiteSpace(singleRaw))
        {
            decodedJson = WebUtility.UrlDecode(singleRaw) ?? "[]";
            return true;
        }

        if (cookies.TryGetValue(ChunkCountCookieName, out var countStr) &&
            int.TryParse(countStr, out var chunkCount) &&
            chunkCount > 0 &&
            chunkCount <= MaxChunkClearCount)
        {
            var sb = new StringBuilder();
            for (var i = 0; i < chunkCount; i++)
            {
                if (!cookies.TryGetValue($"{CookieName}_{i}", out var chunk) || string.IsNullOrEmpty(chunk))
                {
                    return false;
                }
                sb.Append(chunk);
            }

            decodedJson = WebUtility.UrlDecode(sb.ToString()) ?? "[]";
            return true;
        }

        return false;
    }

    public static void DeleteSidebarMenuCookies(IResponseCookies cookies)
    {
        cookies.Delete(CookieName);
        cookies.Delete(ChunkCountCookieName);
        for (var i = 0; i < MaxChunkClearCount; i++)
        {
            cookies.Delete($"{CookieName}_{i}");
        }
    }
}
