package com.alysion.tcg_api.security;

import com.alysion.tcg_api.exception.PayloadTooLargeException;
import jakarta.servlet.FilterChain;
import jakarta.servlet.ReadListener;
import jakarta.servlet.ServletException;
import jakarta.servlet.ServletInputStream;
import jakarta.servlet.http.HttpServletRequest;
import jakarta.servlet.http.HttpServletRequestWrapper;
import jakarta.servlet.http.HttpServletResponse;
import org.springframework.http.MediaType;
import org.springframework.web.filter.OncePerRequestFilter;
import java.io.BufferedReader;
import java.io.IOException;
import java.io.InputStreamReader;
import java.nio.charset.Charset;
import java.nio.charset.StandardCharsets;

/**
 * Limita el tamaño real del cuerpo HTTP sobre /api/** (Content-Length + conteo real de bytes en stream/reader)
 * para prevenir DoS por payloads gigantes o Transfer-Encoding: chunked.
 * No se anota con @Component para evitar doble registro con SecurityConfig.
 */
public class PayloadSizeLimitFilter extends OncePerRequestFilter {

    public static final long DEFAULT_API_MAX_BYTES = 64L * 1024L;          // 64 KB
    public static final long COLLECTION_IMPORT_MAX_BYTES = 1024L * 1024L;  // 1 MB

    @Override
    protected void doFilterInternal(
            HttpServletRequest request,
            HttpServletResponse response,
            FilterChain filterChain
    ) throws ServletException, IOException {
        String path = request.getRequestURI();
        if (path == null || !path.startsWith("/api/")) {
            filterChain.doFilter(request, response);
            return;
        }

        long maxBytes = resolveMaxBytes(path);
        long contentLength = request.getContentLengthLong();
        if (contentLength > maxBytes) {
            writePayloadTooLarge(response, maxBytes);
            return;
        }

        SizeLimitedRequestWrapper wrappedRequest = new SizeLimitedRequestWrapper(request, maxBytes);
        try {
            filterChain.doFilter(wrappedRequest, response);
        } catch (PayloadTooLargeException ex) {
            if (!response.isCommitted()) {
                writePayloadTooLarge(response, maxBytes);
            }
        } catch (ServletException ex) {
            if (hasPayloadTooLargeCause(ex) && !response.isCommitted()) {
                writePayloadTooLarge(response, maxBytes);
                return;
            }
            throw ex;
        }
    }

    private long resolveMaxBytes(String path) {
        if ("/api/collection/import".equals(path)) {
            return COLLECTION_IMPORT_MAX_BYTES;
        }
        return DEFAULT_API_MAX_BYTES;
    }

    private boolean hasPayloadTooLargeCause(Throwable throwable) {
        Throwable current = throwable;
        while (current != null) {
            if (current instanceof PayloadTooLargeException) {
                return true;
            }
            current = current.getCause();
        }
        return false;
    }

    private void writePayloadTooLarge(HttpServletResponse response, long maxBytes) throws IOException {
        String limitLabel = maxBytes >= 1024L * 1024L
                ? (maxBytes / (1024L * 1024L)) + " MB"
                : (maxBytes / 1024L) + " KB";
        response.setStatus(HttpServletResponse.SC_REQUEST_ENTITY_TOO_LARGE);
        response.setCharacterEncoding(StandardCharsets.UTF_8.name());
        response.setContentType(MediaType.APPLICATION_JSON_VALUE);
        response.getWriter().write(
                "{\"message\":\"El cuerpo de la petición supera el tamaño máximo permitido (" + limitLabel + ").\"}"
        );
    }

    private static final class SizeLimitedRequestWrapper extends HttpServletRequestWrapper {

        private final long maxBytes;
        private ServletInputStream limitedInputStream;
        private BufferedReader limitedReader;

        private SizeLimitedRequestWrapper(HttpServletRequest request, long maxBytes) {
            super(request);
            this.maxBytes = maxBytes;
        }

        @Override
        public ServletInputStream getInputStream() throws IOException {
            if (limitedInputStream == null) {
                limitedInputStream = new CountingServletInputStream(super.getInputStream(), maxBytes);
            }
            return limitedInputStream;
        }

        @Override
        public BufferedReader getReader() throws IOException {
            if (limitedReader == null) {
                String encoding = getCharacterEncoding();
                Charset charset = (encoding != null && !encoding.isBlank())
                        ? Charset.forName(encoding)
                        : StandardCharsets.UTF_8;
                limitedReader = new BufferedReader(new InputStreamReader(getInputStream(), charset));
            }
            return limitedReader;
        }
    }

    private static final class CountingServletInputStream extends ServletInputStream {

        private final ServletInputStream delegate;
        private final long maxBytes;
        private long bytesRead = 0L;

        private CountingServletInputStream(ServletInputStream delegate, long maxBytes) {
            this.delegate = delegate;
            this.maxBytes = maxBytes;
        }

        @Override
        public int read() throws IOException {
            int data = delegate.read();
            if (data != -1) {
                incrementAndCheck(1);
            }
            return data;
        }

        @Override
        public int read(byte[] b, int off, int len) throws IOException {
            int count = delegate.read(b, off, len);
            if (count > 0) {
                incrementAndCheck(count);
            }
            return count;
        }

        private void incrementAndCheck(int count) throws PayloadTooLargeException {
            bytesRead += count;
            if (bytesRead > maxBytes) {
                throw new PayloadTooLargeException(
                        "El cuerpo de la petición supera el tamaño máximo permitido."
                );
            }
        }

        @Override
        public boolean isFinished() {
            return delegate.isFinished();
        }

        @Override
        public boolean isReady() {
            return delegate.isReady();
        }

        @Override
        public void setReadListener(ReadListener readListener) {
            delegate.setReadListener(readListener);
        }

        @Override
        public void close() throws IOException {
            delegate.close();
        }
    }
}
