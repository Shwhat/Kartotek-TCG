package com.shwhat.kartotek;

import java.net.URI;
import java.net.URISyntaxException;
import java.util.Locale;

/** Which server addresses the app may use: HTTPS anywhere, plain HTTP only on a home network. Matches isPrivateAddress in platform.ts. */
final class ServerAddress {
    static final String REJECTED = "Enter an HTTPS server address, or an HTTP address on your home network.";

    private ServerAddress() {}

    static boolean isAllowed(String server) {
        URI address = parse(server);
        if (address == null) return false;
        return "https".equalsIgnoreCase(address.getScheme()) || isPlainHttp(server);
    }

    /** True for a plain HTTP address on a home network. */
    static boolean isPlainHttp(String server) {
        URI address = parse(server);
        return address != null && "http".equalsIgnoreCase(address.getScheme()) && isPrivateHost(address.getHost());
    }

    private static URI parse(String server) {
        if (server == null) return null;
        try {
            URI address = new URI(server);
            return address.getHost() == null || address.getRawUserInfo() != null ? null : address;
        } catch (URISyntaxException error) {
            return null;
        }
    }

    private static boolean isPrivateHost(String name) {
        String host = name.toLowerCase(Locale.ROOT);
        if (host.equals("localhost") || host.endsWith(".local") || host.endsWith(".lan") || host.endsWith(".home.arpa")) return true;
        if (!host.matches("\\d{1,3}(\\.\\d{1,3}){3}")) return false;
        String[] parts = host.split("\\.");
        int[] numbers = new int[4];
        for (int index = 0; index < 4; index++) {
            numbers[index] = Integer.parseInt(parts[index]);
            if (numbers[index] > 255) return false;
        }
        int a = numbers[0];
        int b = numbers[1];
        return a == 10 || a == 127 || (a == 192 && b == 168) || (a == 172 && b >= 16 && b <= 31) || (a == 100 && b >= 64 && b <= 127);
    }
}
