/**
 * ZamZam Trims (BD) Limited - Dashboard Page Permissions Helper
 * Resolves IsView, IsInsert, IsModify, IsDelete for the current page
 * from cached permissions and live SecurityRolePermission API.
 */
window.ZamZamPermissions = (function () {
    'use strict';

    function getRawCookieValue(name) {
        const cookies = document.cookie.split(';');
        for (let c of cookies) {
            const idx = c.indexOf('=');
            if (idx === -1) continue;
            const key = c.slice(0, idx).trim();
            if (key === name) {
                return c.slice(idx + 1).trim();
            }
        }
        return '';
    }

    function getCookieValue(name) {
        const raw = getRawCookieValue(name);
        return raw ? decodeURIComponent(raw) : '';
    }

    function getSidebarMenusJson() {
        const single = getCookieValue('zamzam_sidebar_menus');
        if (single) return single;

        const count = parseInt(getRawCookieValue('zamzam_sidebar_menus_count'), 10);
        if (!isNaN(count) && count > 0) {
            let combined = '';
            for (let i = 0; i < count; i++) {
                const chunk = getRawCookieValue(`zamzam_sidebar_menus_${i}`);
                if (!chunk) return '';
                combined += chunk;
            }
            return decodeURIComponent(combined);
        }
        return '';
    }

    function getAuthToken() {
        let token = localStorage.getItem('token') || '';
        if (!token) {
            token = getCookieValue('zamzam_token') || getCookieValue('token');
        }
        return token;
    }

    function getCurrentUserRoleId() {
        try {
            const userRaw = localStorage.getItem('user');
            if (userRaw) {
                const user = JSON.parse(userRaw);
                const directId = user.roleId ?? user.RoleId;
                if (directId != null && directId !== '') {
                    const parsed = parseInt(directId, 10);
                    if (!isNaN(parsed)) return parsed;
                }
            }
        } catch (e) {}

        const token = getAuthToken();
        if (token && token.split('.').length === 3) {
            try {
                const base64Url = token.split('.')[1];
                const base64 = base64Url.replace(/-/g, '+').replace(/_/g, '/');
                const jsonPayload = decodeURIComponent(atob(base64).split('').map(function (c) {
                    return '%' + ('00' + c.charCodeAt(0).toString(16)).slice(-2);
                }).join(''));
                const claims = JSON.parse(jsonPayload);
                const claimRoleId = claims.RoleId ?? claims.roleId ?? claims.roleid;
                if (claimRoleId != null && claimRoleId !== '') {
                    const parsed = parseInt(claimRoleId, 10);
                    if (!isNaN(parsed)) return parsed;
                }
            } catch (e) {}
        }
        return null;
    }

    function resolvePagePermissions(options) {
        const controller = String((options && options.controller) || '').toLowerCase();
        const action = String((options && options.action) || '').toLowerCase();
        const apiBaseUrl = String((options && options.apiBaseUrl) || 'https://localhost:7148').replace(/\/+$/, '');
        const onChange = (options && typeof options.onChange === 'function') ? options.onChange : function () {};

        let menuId = null;

        try {
            const rawSidebar = getSidebarMenusJson();
            if (rawSidebar) {
                const menus = JSON.parse(rawSidebar);
                if (Array.isArray(menus)) {
                    const match = menus.find(m =>
                        m &&
                        String(m.c || '').toLowerCase() === controller &&
                        String(m.a || '').toLowerCase() === action
                    );
                    if (match) {
                        menuId = match.id;
                    }
                }
            }
        } catch (e) {}

        function findMatch(perms) {
            if (!Array.isArray(perms)) return null;
            return perms.find(p =>
                p && (
                    (menuId != null && p.securityManuId === menuId) ||
                    (String(p.controllerName || '').toLowerCase() === controller &&
                     String(p.actionName || '').toLowerCase() === action)
                )
            ) || null;
        }

        function normalize(p) {
            return {
                isView: Boolean(p && p.isView),
                isInsert: Boolean(p && p.isInsert),
                isModify: Boolean(p && p.isModify),
                isDelete: Boolean(p && p.isDelete)
            };
        }

        try {
            const rawPerms = localStorage.getItem('zamzam_role_permissions');
            if (rawPerms) {
                const match = findMatch(JSON.parse(rawPerms));
                if (match) {
                    onChange(normalize(match));
                }
            }
        } catch (e) {}

        const roleId = getCurrentUserRoleId();
        const token = getAuthToken();
        if (!roleId || !token || typeof $ === 'undefined') return;

        $.ajax({
            url: `${apiBaseUrl}/api/SecurityRolePermission/GetAllByRoleId/${roleId}`,
            type: 'GET',
            dataType: 'json',
            headers: {
                'Accept': 'application/json',
                'Authorization': `Bearer ${token}`
            },
            cache: false,
            timeout: 10000,
            success: function (res) {
                const perms = (res && res.succeeded !== false && Array.isArray(res.data))
                    ? res.data
                    : (Array.isArray(res) ? res : []);
                onChange(normalize(findMatch(perms)));
            },
            error: function (err) {
                console.warn(`[Permissions] Failed to load live permissions for ${controller}/${action}:`, err);
            }
        });
    }

    function toggleButtonVisibility(selector, isVisible) {
        const $btn = $(selector);
        if (!$btn.length) return;
        if (isVisible) {
            $btn.removeClass('d-none').addClass('d-inline-flex');
        } else {
            $btn.removeClass('d-inline-flex').addClass('d-none');
        }
    }

    return {
        resolvePagePermissions: resolvePagePermissions,
        toggleButtonVisibility: toggleButtonVisibility
    };
})();
