/**
 * ZamZam Trims (BD) Limited - Dashboard Overview (dashboard-index.js)
 * -------------------------------------------------------------------
 * Loads summary metric cards from:
 * - {ApiBaseUrl}/api/Dashboard/GetEmployeeCount
 * - {ApiBaseUrl}/api/Dashboard/GetScheduledTaskCount
 */

$(function () {
    'use strict';

    const $container = $('#dashboardIndexContainer');
    let apiBaseUrl = ($container.data('api-base-url') || 'https://localhost:7148').replace(/\/+$/, '');

    if (window.location.protocol === 'https:' && apiBaseUrl.startsWith('http://localhost:')) {
        apiBaseUrl = apiBaseUrl.replace('http://localhost:', 'https://localhost:');
    }

    const EMPLOYEE_COUNT_URL = `${apiBaseUrl}/api/Dashboard/GetEmployeeCount`;
    const SCHEDULED_TASK_COUNT_URL = `${apiBaseUrl}/api/Dashboard/GetScheduledTaskCount`;

    const $employeeValue = $('#employeeCountValue');
    const $employeeStatus = $('#employeeCountStatus');
    const $taskValue = $('#scheduledTaskCountValue');
    const $taskStatus = $('#scheduledTaskCountStatus');
    const $refreshBtn = $('#btnRefreshOverview');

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

    function buildHeaders() {
        const headers = { 'Accept': 'application/json' };
        const token = getAuthToken();
        if (token) {
            headers['Authorization'] = `Bearer ${token}`;
        }
        return headers;
    }

    function setCardLoading($valueEl) {
        $valueEl.text('').addClass('is-loading');
    }

    function setCardValue($valueEl, count) {
        $valueEl.removeClass('is-loading');
        const numeric = Number(count);
        $valueEl.text(Number.isFinite(numeric) ? numeric.toLocaleString() : '0');
    }

    function setCardError($valueEl, $statusEl, fallbackHtml) {
        $valueEl.removeClass('is-loading').text('—');
        if ($statusEl && $statusEl.length) {
            $statusEl.html(fallbackHtml);
        }
    }

    function fetchMetric(url, $valueEl, $statusEl, defaultStatusHtml) {
        setCardLoading($valueEl);
        $statusEl.html(defaultStatusHtml);

        return $.ajax({
            url: url,
            type: 'GET',
            dataType: 'json',
            headers: buildHeaders(),
            cache: false,
            timeout: 15000
        }).done(function (response) {
            if (response && response.succeeded !== false && response.data !== undefined && response.data !== null) {
                setCardValue($valueEl, response.data);
            } else {
                setCardError($valueEl, $statusEl, '<i class="bi bi-exclamation-circle text-warning"></i> Unable to load');
            }
        }).fail(function (xhr) {
            if (xhr.status === 401) {
                window.location.href = '/Account/Login';
                return;
            }
            setCardError($valueEl, $statusEl, '<i class="bi bi-exclamation-circle text-danger"></i> Failed to load');
        });
    }

    function loadDashboardMetrics() {
        $refreshBtn.prop('disabled', true);
        $refreshBtn.find('.refresh-icon').addClass('spin-animation');

        $.when(
            fetchMetric(
                EMPLOYEE_COUNT_URL,
                $employeeValue,
                $employeeStatus,
                '<i class="bi bi-person-badge"></i> Active team members'
            ),
            fetchMetric(
                SCHEDULED_TASK_COUNT_URL,
                $taskValue,
                $taskStatus,
                '<i class="bi bi-clock-history"></i> Assigned &amp; scheduled'
            )
        ).always(function () {
            $refreshBtn.prop('disabled', false);
            $refreshBtn.find('.refresh-icon').removeClass('spin-animation');
        });
    }

    $refreshBtn.on('click', function () {
        loadDashboardMetrics();
    });

    loadDashboardMetrics();
});
