package com.flickseat.config;

import java.time.Clock;
import java.time.ZoneId;
import org.springframework.context.annotation.Bean;
import org.springframework.context.annotation.Configuration;

@Configuration
public class TimeConfig {

    @Bean
    public Clock utcClock() {
        return Clock.systemUTC();
    }

    @Bean
    public ZoneId businessZoneId(AppProperties appProperties) {
        return ZoneId.of(appProperties.getBusinessTimezone());
    }
}
