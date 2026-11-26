/**
 * ZamZam Trims (BD) Limited - Change Password Module
 * Endpoint: POST {ApiBaseUrl}/api/Users/ChangePassword
 */

$(function () {
    'use strict';

    const $container = $('#changePasswordPageContainer');
    let apiBaseUrl = ($container.data('api-base-url') || 'https://localhost:7148').replace(/\/+$/, '');

    if (window.location.protocol === 'https:' && apiBaseUrl.startsWith('http://localhost:')) {
        apiBaseUrl = apiBaseUrl.replace('http://localhost:', 'https://localhost:');
    }

    const CHANGE_PASSWORD_URL = `${apiBaseUrl}/api/Users/ChangePassword`;

    const $form = $('#changePasswordForm');
    const $currentPassword = $('#currentPassword');
    const $newPassword = $('#newPassword');
    const $confirmPassword = $('#confirmPassword');

    const $currentPasswordWrapper = $('#currentPasswordWrapper');
    const $newPasswordWrapper = $('#newPasswordWrapper');
    const $confirmPasswordWrapper = $('#confirmPasswordWrapper');

    const $currentPasswordError = $('#currentPasswordError');
    const $newPasswordError = $('#newPasswordError');
    const $confirmPasswordError = $('#confirmPasswordError');

    const $alertBox = $('#changePasswordAlert');
    const $alertText = $('#changePasswordAlertText');
    const $submitBtn = $('#btnSubmitChangePassword');

    const $toast = $('#dashToast');
    const $toastMessage = $('#dashToastMessage');
    let toastTimeout = null;
    let isSubmitting = false;

    function getAuthToken() {
        let token = localStorage.getItem('token') || '';
        if (!token) {
            const cookies = document.cookie.split(';');
            for (const c of cookies) {
                const [key, val] = c.trim().split('=');
                if (key === 'zamzam_token' || key === 'token') {
                    token = decodeURIComponent(val || '');
                    break;
                }
            }
        }
        return token;
    }

    function showToast(message, iconClass = 'bi bi-check-circle-fill text-success') {
        if (!$toast.length) return;
        if (toastTimeout) clearTimeout(toastTimeout);

        $toastMessage.text(message);
        $toast.find('.dash-toast-icon').attr('class', `dash-toast-icon ${iconClass}`);
        $toast.addClass('show');

        toastTimeout = setTimeout(function () {
            $toast.removeClass('show');
        }, 3000);
    }

    function showAlert(message) {
        $alertText.text(message || 'Unable to change password.');
        $alertBox.removeClass('d-none').addClass('d-flex');
    }

    function hideAlert() {
        $alertBox.removeClass('d-flex').addClass('d-none');
    }

    function setFieldError($wrapper, $errorEl, message) {
        if (message) {
            $wrapper.addClass('is-invalid');
            $errorEl.text(message).addClass('show');
        } else {
            $wrapper.removeClass('is-invalid');
            $errorEl.removeClass('show');
        }
    }

    function clearAllErrors() {
        hideAlert();
        setFieldError($currentPasswordWrapper, $currentPasswordError, '');
        setFieldError($newPasswordWrapper, $newPasswordError, '');
        setFieldError($confirmPasswordWrapper, $confirmPasswordError, '');
    }

    function setSubmitState(loading) {
        isSubmitting = loading;
        $submitBtn.prop('disabled', loading);
        if (loading) {
            $submitBtn.html('<span class="spinner-border spinner-border-sm" role="status" aria-hidden="true"></span><span>Changing Password...</span>');
        } else {
            $submitBtn.html('<i class="bi bi-check-circle"></i><span>Change Password</span>');
        }
    }

    function endSessionAndRedirect() {
        if (typeof window.logoutDashboard === 'function') {
            window.logoutDashboard();
            return;
        }
        try {
            localStorage.removeItem('token');
            localStorage.removeItem('user');
            localStorage.removeItem('userDisplayName');
            localStorage.removeItem('userDisplayEmail');
            document.cookie = 'token=; path=/; max-age=0';
            document.cookie = 'zamzam_token=; path=/; max-age=0';
            document.cookie = 'userDisplayName=; path=/; max-age=0';
            document.cookie = 'userDisplayEmail=; path=/; max-age=0';
        } catch (e) {}
        window.location.href = '/Account/Logout';
    }

    // Password visibility toggle
    $('.pw-toggle-btn').on('click', function () {
        const targetSelector = $(this).data('target');
        const $input = $(targetSelector);
        const $icon = $(this).find('i');

        if ($input.attr('type') === 'password') {
            $input.attr('type', 'text');
            $icon.removeClass('bi-eye').addClass('bi-eye-slash');
        } else {
            $input.attr('type', 'password');
            $icon.removeClass('bi-eye-slash').addClass('bi-eye');
        }
    });

    // Clear field errors on input
    $currentPassword.on('input', function () {
        setFieldError($currentPasswordWrapper, $currentPasswordError, '');
        hideAlert();
    });
    $newPassword.on('input', function () {
        setFieldError($newPasswordWrapper, $newPasswordError, '');
        hideAlert();
    });
    $confirmPassword.on('input', function () {
        setFieldError($confirmPasswordWrapper, $confirmPasswordError, '');
        hideAlert();
    });

    function validateForm() {
        let valid = true;
        const currentVal = $currentPassword.val();
        const newVal = $newPassword.val();
        const confirmVal = $confirmPassword.val();

        if (!currentVal) {
            setFieldError($currentPasswordWrapper, $currentPasswordError, 'Current password is required.');
            valid = false;
        }

        if (!newVal) {
            setFieldError($newPasswordWrapper, $newPasswordError, 'New password is required.');
            valid = false;
        } else if (newVal.length < 6) {
            setFieldError($newPasswordWrapper, $newPasswordError, 'Password must be at least 6 characters long.');
            valid = false;
        }

        if (!confirmVal) {
            setFieldError($confirmPasswordWrapper, $confirmPasswordError, 'Confirm password is required.');
            valid = false;
        } else if (newVal !== confirmVal) {
            setFieldError($confirmPasswordWrapper, $confirmPasswordError, 'New password and confirm password do not match.');
            valid = false;
        }

        return valid;
    }

    function extractErrorMessage(xhr, fallback) {
        const json = xhr.responseJSON;
        if (json) {
            if (json.message) return json.message;
            if (Array.isArray(json.errors) && json.errors.length > 0) {
                return json.errors.join(' ');
            }
            if (json.errors && typeof json.errors === 'object') {
                const list = [];
                for (const key in json.errors) {
                    const val = json.errors[key];
                    if (Array.isArray(val)) list.push(...val);
                    else if (val) list.push(String(val));
                }
                if (list.length > 0) return list.join(' ');
            }
            if (json.title) return json.title;
        }
        return fallback || 'Failed to change password. Please check your current password and try again.';
    }

    $form.on('submit', function (e) {
        e.preventDefault();
        if (isSubmitting) return;

        clearAllErrors();
        if (!validateForm()) return;

        const token = getAuthToken();
        if (!token) {
            showToast('Session expired. Please sign in again.', 'bi bi-shield-lock-fill text-warning');
            setTimeout(endSessionAndRedirect, 1000);
            return;
        }

        const payload = {
            currentPassword: $currentPassword.val(),
            newPassword: $newPassword.val(),
            confirmPassword: $confirmPassword.val()
        };

        setSubmitState(true);

        $.ajax({
            url: CHANGE_PASSWORD_URL,
            type: 'POST',
            contentType: 'application/json',
            data: JSON.stringify(payload),
            headers: {
                'Accept': '*/*',
                'Authorization': `Bearer ${token}`
            },
            timeout: 15000,
            success: function (response) {
                if (response && response.succeeded === false) {
                    setSubmitState(false);
                    const msg = response.message || (Array.isArray(response.errors) ? response.errors.join(' ') : '') || 'Failed to change password.';
                    showAlert(msg);
                    return;
                }

                showToast((response && response.message) || 'Password changed successfully! Redirecting to login...', 'bi bi-check-circle-fill text-success');
                setTimeout(endSessionAndRedirect, 1200);
            },
            error: function (xhr, status, error) {
                setSubmitState(false);

                if (xhr.status === 401) {
                    showToast('Session expired. Please sign in again.', 'bi bi-shield-lock-fill text-warning');
                    setTimeout(endSessionAndRedirect, 1200);
                    return;
                }

                const msg = extractErrorMessage(xhr, error);
                showAlert(msg);
            }
        });
    });
});
