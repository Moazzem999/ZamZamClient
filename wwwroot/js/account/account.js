/**
 * ZamZam Trims (BD) Limited - Account Controller Script (account.js)
 * ------------------------------------------------------------------
 * Handles direct Ajax login API call to:
 * {ApiBaseUrl}/api/Auth/Login
 * Caches token/user in localStorage without toast notifications.
 */

$(function () {
    'use strict';

    // 1. Password Visibility Toggle
    const $toggleBtn = $('#togglePasswordBtn');
    const $passwordInput = $('#passwordInput');
    const $toggleIcon = $('#togglePasswordIcon');

    if ($toggleBtn.length && $passwordInput.length && $toggleIcon.length) {
        $toggleBtn.on('click', function () {
            const isPassword = $passwordInput.attr('type') === 'password';
            $passwordInput.attr('type', isPassword ? 'text' : 'password');
            $toggleIcon.attr('class', isPassword ? 'bi bi-eye-slash' : 'bi bi-eye');
            $toggleBtn.attr('title', isPassword ? 'Hide password' : 'Show password');
        });
    }

    // 2. Direct Ajax Login Call
    const $loginForm = $('#loginForm');
    const $submitBtn = $('#loginSubmitBtn');
    const $usernameInput = $('#usernameInput');
    const $summaryError = $('#loginSummaryError');
    const $successBanner = $('#loginSuccessBanner');

    // Retrieve ApiBaseUrl dynamically from form data attribute (set from appsettings.json)
    const configuredBaseUrl = $loginForm.data('api-base-url') || 'https://localhost:7148';
    const apiBaseUrl = configuredBaseUrl.toString().replace(/\/+$/, '');
    const LOGIN_API_URL = `${apiBaseUrl}/api/Auth/Login`;

    function escapeHtml(str) {
        if (!str) return '';
        return $('<div>').text(str).html();
    }

    function extractRoleId(data, user, token) {
        const directId = user.roleId ?? user.RoleId ?? data.roleId ?? data.RoleId;
        if (directId != null && directId !== '') {
            const parsed = parseInt(directId, 10);
            if (!isNaN(parsed)) return parsed;
        }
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
            } catch (e) {
                console.warn('JWT decode error:', e);
            }
        }
        return null;
    }

    function clearSidebarMenuCookies() {
        document.cookie = 'zamzam_sidebar_menus=; path=/; max-age=0; SameSite=Lax';
        document.cookie = 'zamzam_sidebar_menus_count=; path=/; max-age=0; SameSite=Lax';
        for (let i = 0; i < 20; i++) {
            document.cookie = `zamzam_sidebar_menus_${i}=; path=/; max-age=0; SameSite=Lax`;
        }
    }

    function writeSidebarMenuCookies(compactMenus, expiresIn) {
        clearSidebarMenuCookies();
        const encoded = encodeURIComponent(JSON.stringify(compactMenus || []));
        const chunkSize = 3500;

        if (encoded.length <= chunkSize) {
            document.cookie = `zamzam_sidebar_menus=${encoded}; path=/; max-age=${expiresIn}; SameSite=Lax`;
            return;
        }

        const totalChunks = Math.ceil(encoded.length / chunkSize);
        document.cookie = `zamzam_sidebar_menus_count=${totalChunks}; path=/; max-age=${expiresIn}; SameSite=Lax`;
        for (let i = 0; i < totalChunks; i++) {
            const chunk = encoded.slice(i * chunkSize, (i + 1) * chunkSize);
            document.cookie = `zamzam_sidebar_menus_${i}=${chunk}; path=/; max-age=${expiresIn}; SameSite=Lax`;
        }
    }

    function fetchAndStoreSidebarMenus(roleId, token, expiresIn) {
        const deferred = $.Deferred();
        if (!roleId || !token) {
            writeSidebarMenuCookies([], expiresIn);
            deferred.resolve();
            return deferred.promise();
        }

        const headers = {
            'Accept': 'application/json',
            'Authorization': `Bearer ${token}`
        };

        const permsReq = $.ajax({
            url: `${apiBaseUrl}/api/SecurityRolePermission/GetAllByRoleId/${roleId}`,
            type: 'GET',
            dataType: 'json',
            headers: headers,
            cache: false,
            timeout: 10000
        });

        const menusReq = $.ajax({
            url: `${apiBaseUrl}/api/SecurityManu/GetAllSecurityManus`,
            type: 'GET',
            dataType: 'json',
            headers: headers,
            cache: false,
            timeout: 10000
        });

        $.when(permsReq, menusReq)
            .done(function (permsResult, menusResult) {
                const permsRes = permsResult[0];
                const menusRes = menusResult[0];

                const perms = (permsRes && permsRes.succeeded !== false && Array.isArray(permsRes.data))
                    ? permsRes.data
                    : (Array.isArray(permsRes) ? permsRes : []);

                const allMenus = (menusRes && menusRes.succeeded !== false && Array.isArray(menusRes.data))
                    ? menusRes.data
                    : (Array.isArray(menusRes) ? menusRes : []);

                const menuById = {};
                allMenus.forEach(function (m) {
                    if (m && m.id != null) {
                        menuById[m.id] = m;
                    }
                });

                const enrichedPerms = perms.map(function (p) {
                    const m = menuById[p.securityManuId] || {};
                    return {
                        id: p.id,
                        roleId: p.roleId,
                        securityManuId: p.securityManuId,
                        controllerName: p.controllerName || m.controllerName || '',
                        actionName: p.actionName || m.actionName || '',
                        isView: p.isView === true,
                        isInsert: p.isInsert === true,
                        isModify: p.isModify === true,
                        isDelete: p.isDelete === true,
                        isReport: p.isReport === true
                    };
                });

                try {
                    localStorage.setItem('zamzam_role_permissions', JSON.stringify(enrichedPerms));
                } catch (storageEx) {
                    console.warn('LocalStorage permissions error:', storageEx);
                }

                const compactMenus = perms
                    .filter(function (p) { return p && p.isView === true; })
                    .map(function (p) {
                        const m = menuById[p.securityManuId] || {};
                        return {
                            id: p.securityManuId,
                            p: p.parentManuId != null ? p.parentManuId : (m.parentManuId != null ? m.parentManuId : null),
                            n: p.securityManuName || m.manuName || '',
                            c: p.controllerName || m.controllerName || '',
                            a: p.actionName || m.actionName || '',
                            i: p.icon || m.icon || '',
                            s: p.sort != null ? p.sort : (m.sort != null ? m.sort : 0)
                        };
                    })
                    .sort(function (a, b) { return (a.s || 0) - (b.s || 0); });

                writeSidebarMenuCookies(compactMenus, expiresIn);
                deferred.resolve();
            })
            .fail(function (err) {
                console.warn('Sidebar menu load error after login:', err);
                deferred.resolve();
            });

        return deferred.promise();
    }

    // Ajax Form Submission Handler
    if ($loginForm.length && $submitBtn.length) {
        $loginForm.on('submit', function (e) {
            e.preventDefault();

            // Clear previous alerts
            $summaryError.addClass('d-none').text('');
            $successBanner.addClass('d-none').html('');

            const userName = ($usernameInput.val() || '').trim();
            const password = $passwordInput.val() || '';

            if (!userName || !password) {
                $summaryError.removeClass('d-none').text('Please enter both username and password.');
                return;
            }

            // Set button loading state
            $submitBtn.prop('disabled', true);
            const originalButtonHtml = $submitBtn.html();
            $submitBtn.html('<span class="spinner-border spinner-border-sm me-2" role="status" aria-hidden="true"></span> Authenticating...');

            // Direct Ajax Call to Login API
            $.ajax({
                url: LOGIN_API_URL,
                type: 'POST',
                contentType: 'application/json; charset=utf-8',
                dataType: 'json',
                data: JSON.stringify({
                    userName: userName,
                    password: password
                }),
                success: function (response) {
                    console.log('Login API Response:', response);

                    // If API returned succeeded: true or HTTP 200
                    if (response && (response.succeeded === true || response.statusCode === 200)) {
                        const data = response.data || {};
                        const user = data.user || {};
                        const token = data.token || '';
                        const expiresIn = data.expiresIn ? data.expiresIn * 60 : 1800;

                        // Extract user displayName and displayEmail from API response
                        const displayName = user.name || user.Name || user.userName || user.UserName || userName;
                        const displayEmail = user.email || user.Email || '';

                        // Cache token & user in localStorage
                        if (token) {
                            try {
                                localStorage.setItem('token', token);
                                localStorage.setItem('user', JSON.stringify(user));
                                localStorage.setItem('userDisplayName', displayName);
                                localStorage.setItem('userDisplayEmail', displayEmail);
                            } catch (storageEx) {
                                console.warn('LocalStorage error:', storageEx);
                            }

                            // Set cookies for server-side authorization and header population
                            document.cookie = `zamzam_token=${encodeURIComponent(token)}; path=/; max-age=${expiresIn}; SameSite=Lax`;
                            document.cookie = `token=${encodeURIComponent(token)}; path=/; max-age=${expiresIn}; SameSite=Lax`;
                            document.cookie = `userDisplayName=${encodeURIComponent(displayName)}; path=/; max-age=${expiresIn}; SameSite=Lax`;
                            document.cookie = `userDisplayEmail=${encodeURIComponent(displayEmail)}; path=/; max-age=${expiresIn}; SameSite=Lax`;
                        }

                        // Fetch role sidebar permissions once on login, store in cookie, then redirect
                        const roleId = extractRoleId(data, user, token);
                        fetchAndStoreSidebarMenus(roleId, token, expiresIn).always(function () {
                            window.location.href = '/Dashboard';
                        });
                    } else {
                        // Backend returned failed result
                        const errorMsg = response?.message || 'Invalid username or password. Please verify credentials.';
                        $summaryError.removeClass('d-none').text(errorMsg);
                    }
                },
                error: function (xhr, status, error) {
                    console.error('Login API Error:', status, error, xhr);

                    let errorMsg = 'Unable to connect to the authentication server at ' + LOGIN_API_URL + '. Please ensure the API is running.';
                    if (xhr.responseJSON && xhr.responseJSON.message) {
                        errorMsg = xhr.responseJSON.message;
                    } else if (xhr.responseText) {
                        try {
                            const parsed = JSON.parse(xhr.responseText);
                            if (parsed.message) errorMsg = parsed.message;
                        } catch (e) {
                            // Non-json response
                        }
                    }

                    $summaryError.removeClass('d-none').text(errorMsg);
                },
                complete: function () {
                    // Restore button state
                    $submitBtn.prop('disabled', false);
                    $submitBtn.html(originalButtonHtml);
                }
            });
        });
    }
});
