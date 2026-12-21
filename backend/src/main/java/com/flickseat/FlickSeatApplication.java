package com.flickseat;

import org.springframework.boot.SpringApplication;
import org.springframework.boot.autoconfigure.SpringBootApplication;
import org.springframework.boot.context.properties.ConfigurationPropertiesScan;

@SpringBootApplication
@ConfigurationPropertiesScan
public class FlickSeatApplication {

    public static void main(String[] args) {
        SpringApplication.run(FlickSeatApplication.class, args);
    }
}
