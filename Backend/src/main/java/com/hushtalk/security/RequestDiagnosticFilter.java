
package com.hushtalk.security;

import jakarta.servlet.FilterChain;
import jakarta.servlet.ServletException;
import jakarta.servlet.http.HttpServletRequest;
import jakarta.servlet.http.HttpServletResponse;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.core.Ordered;
import org.springframework.core.annotation.Order;
import org.springframework.stereotype.Component;
import org.springframework.web.filter.OncePerRequestFilter;

import java.io.IOException;

@Component
@Order(Ordered.HIGHEST_PRECEDENCE)
public class RequestDiagnosticFilter extends OncePerRequestFilter {

    private static final Logger log =
            LoggerFactory.getLogger(RequestDiagnosticFilter.class);

    @Override
    protected void doFilterInternal(
            HttpServletRequest request,
            HttpServletResponse response,
            FilterChain filterChain
    ) throws ServletException, IOException {

        String method = request.getMethod();
        String uri = request.getRequestURI();

        log.info("[REQUEST IN] {} {} | Origin: {}",
                method,
                uri,
                request.getHeader("Origin"));

        try {
            filterChain.doFilter(request, response);
        } finally {
            log.info("[REQUEST OUT] {} {} | Status: {}",
                    method,
                    uri,
                    response.getStatus());
        }
    }
}
